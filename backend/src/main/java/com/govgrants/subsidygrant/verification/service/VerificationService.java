package com.govgrants.subsidygrant.verification.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.application.service.ApplicationWorkflowService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.BadRequestException;
import com.govgrants.subsidygrant.common.exception.BusinessRuleException;
import com.govgrants.subsidygrant.common.exception.ConflictException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.common.exception.SeparationOfDutiesException;
import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import com.govgrants.subsidygrant.eligibility.domain.SettingsSnapshot;
import com.govgrants.subsidygrant.eligibility.service.RiskTierPolicy;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.storage.domain.StoredFile;
import com.govgrants.subsidygrant.storage.service.StorageService;
import com.govgrants.subsidygrant.user.service.SettingsCacheService;
import com.govgrants.subsidygrant.verification.api.*;
import com.govgrants.subsidygrant.verification.domain.*;
import com.govgrants.subsidygrant.verification.repository.FieldReportPhotoRepository;
import com.govgrants.subsidygrant.verification.repository.FieldReportRepository;
import com.govgrants.subsidygrant.verification.repository.VerificationStepRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;

/** Field verification and multi-level review decisions (REQ-VER-01/02, BR-ROUTE, BR-SOD). */
@Service
@Transactional
public class VerificationService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final int MAX_PHOTOS = 5;

    private final ApplicationRepository applications;
    private final FieldReportRepository reports;
    private final FieldReportPhotoRepository photos;
    private final VerificationStepRepository steps;
    private final ApplicationAccessService access;
    private final ApplicationWorkflowService workflow;
    private final StorageService storage;
    private final RiskTierPolicy riskTierPolicy;
    private final SettingsCacheService settings;
    private final com.govgrants.subsidygrant.application.service.ApplicationService applicationService;

    public VerificationService(ApplicationRepository applications, FieldReportRepository reports,
                               FieldReportPhotoRepository photos, VerificationStepRepository steps,
                               ApplicationAccessService access, ApplicationWorkflowService workflow,
                               StorageService storage, RiskTierPolicy riskTierPolicy, SettingsCacheService settings,
                               com.govgrants.subsidygrant.application.service.ApplicationService applicationService) {
        this.applicationService = applicationService;
        this.applications = applications;
        this.reports = reports;
        this.photos = photos;
        this.steps = steps;
        this.access = access;
        this.workflow = workflow;
        this.storage = storage;
        this.riskTierPolicy = riskTierPolicy;
        this.settings = settings;
    }

    // ── Field report (T03) ──────────────────────────────────────────────────────────────────────

    public FieldReportResponse fileFieldReport(UUID applicationId, FieldReportRequest req,
                                               List<MultipartFile> files, ActorContext actor) {
        access.requireRole(actor, FIELD_OFFICER);
        Application app = load(applicationId);
        if (!actor.userId().equals(app.getAssignedFieldOfficerId())) {
            throw new AccessDeniedException("Only the assigned field officer can file a report");
        }
        if (app.getStatus() != ApplicationStatus.FIELD_PENDING) {
            throw new ConflictException("INVALID_STATUS_TRANSITION",
                    "Field reports can only be filed while the application is FIELD_PENDING");
        }
        requireNotActedElsewhere(app, actor, VerificationLevel.FIELD);

        LocalDate today = LocalDate.now(IST);
        LocalDate submitted = app.getSubmittedAt() == null ? today : app.getSubmittedAt().atZone(IST).toLocalDate();
        if (req.visitDate().isBefore(submitted) || req.visitDate().isAfter(today)) {
            throw new BusinessRuleException("INVALID_VISIT_DATE", "Visit date must be between submission date and today");
        }
        BigDecimal min = app.getScheme().getMinGrantAmount();
        if (req.recommendedAmount().compareTo(min) < 0 || req.recommendedAmount().compareTo(app.getRequestedAmount()) > 0) {
            throw new BusinessRuleException("AMOUNT_OUT_OF_RANGE",
                    "Recommended amount must be between " + min + " and the requested amount " + app.getRequestedAmount());
        }
        List<MultipartFile> uploads = files == null ? List.of() : files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (uploads.size() > MAX_PHOTOS) throw new BadRequestException("TOO_MANY_FILES", "At most 5 photos are allowed");

        int nextNo = reports.findFirstByApplicationIdOrderByReportNoDesc(app.getId()).map(r -> r.getReportNo() + 1).orElse(1);
        FieldReport report = reports.save(FieldReport.builder().applicationId(app.getId()).reportNo(nextNo)
                .fieldOfficerId(actor.userId()).visitDate(req.visitDate()).finding(req.finding())
                .remarks(req.remarks().trim()).recommendedAmount(req.recommendedAmount()).build());
        List<UUID> fileIds = new ArrayList<>();
        for (MultipartFile f : uploads) {
            StoredFile stored = storage.store(f, StorageService.IMAGES, "field-reports/" + app.getId(), actor.userId());
            photos.save(FieldReportPhoto.builder().fieldReportId(report.getId()).fileId(stored.getId()).build());
            fileIds.add(stored.getId());
        }

        // BR-RISK-2: recompute with recommended amount + finding; tier never decreases.
        int score = app.getEligibilityScore() == null ? 0 : app.getEligibilityScore();
        RiskTier recomputed = riskTierPolicy.determine(score, req.recommendedAmount(), req.finding(), snapshot());
        app.setRiskTier(riskTierPolicy.escalateOnly(app.getRiskTier(), recomputed));
        app.setApprovedAmount(req.recommendedAmount()); // BR-BUD-3 default
        workflow.transition(app, ApplicationStatus.DISTRICT_REVIEW, actor, "FIELD_REPORT",
                "Field report #" + nextNo + ": " + req.finding(), "Field verification completed");
        return toResponse(report, fileIds);
    }

    // ── Decisions (REQ-VER-02) ──────────────────────────────────────────────────────────────────

    /** Records the decision and returns the caller's view of the updated application. */
    public com.govgrants.subsidygrant.application.api.ApplicationResponse decideAndView(UUID applicationId,
            DecisionRequest req, ActorContext actor) {
        return applicationService.view(decide(applicationId, req, actor), actor);
    }

    public Application decide(UUID applicationId, DecisionRequest req, ActorContext actor) {
        if (actor.hasRole(ADMIN)) throw new AccessDeniedException("Administrators cannot decide applications (INV-05)");
        Application app = load(applicationId);
        VerificationLevel level = VerificationLevel.forStatus(app.getStatus());
        if (level == null || level == VerificationLevel.FIELD) {
            throw new ConflictException("INVALID_STATUS_TRANSITION",
                    "Application in status " + app.getStatus() + " is not awaiting a review decision");
        }
        if (req.level() != null && req.level() != level) {
            throw new ConflictException("LEVEL_MISMATCH", "Application is awaiting a " + level + " decision, not " + req.level());
        }
        access.requireRole(actor, level == VerificationLevel.FINANCE ? FINANCE_APPROVER : DISTRICT_OFFICER);
        access.requireScope(app, actor);
        requireNotActedElsewhere(app, actor, level);
        validateDecision(req, level);

        if (req.approvedAmount() != null) {
            BigDecimal ceiling = reports.findFirstByApplicationIdOrderByReportNoDesc(app.getId())
                    .map(FieldReport::getRecommendedAmount).orElse(app.getRequestedAmount());
            if (req.approvedAmount().compareTo(app.getScheme().getMinGrantAmount()) < 0 || req.approvedAmount().compareTo(ceiling) > 0) {
                throw new BusinessRuleException("AMOUNT_OUT_OF_RANGE",
                        "Approved amount must be between " + app.getScheme().getMinGrantAmount() + " and " + ceiling);
            }
            app.setApprovedAmount(req.approvedAmount());
        }

        steps.save(VerificationStep.builder().applicationId(app.getId()).level(level).decision(req.decision())
                .officerId(actor.userId()).comment(trim(req.comment())).publicRemark(trim(req.publicRemark()))
                .approvedAmount(req.decision() == VerificationDecision.APPROVE ? app.getApprovedAmount() : null).build());

        String action = level + "_" + req.decision();
        String comment = trim(req.comment());
        String remark = trim(req.publicRemark());
        return switch (req.decision()) {
            case REJECT -> workflow.transition(app, ApplicationStatus.REJECTED, actor, action, comment, remark);
            case RETURN -> workflow.transition(app, ApplicationStatus.FIELD_PENDING, actor, action, comment,
                    remark != null ? remark : "Returned for additional field verification");
            case APPROVE -> approve(app, level, actor, action, comment, remark);
        };
    }

    private Application approve(Application app, VerificationLevel level, ActorContext actor, String action,
                                String comment, String remark) {
        return switch (level) {
            case DISTRICT -> switch (app.getRiskTier() == null ? RiskTier.HIGH : app.getRiskTier()) {
                case HIGH -> workflow.transition(app, ApplicationStatus.SECOND_REVIEW, actor, action, comment, remark);
                case MEDIUM -> workflow.forwardToFinanceOrHold(app, actor, action, comment, remark);
                case LOW -> workflow.approveOrHold(app, actor, action, comment, remark);
            };
            case SECOND_DISTRICT -> workflow.forwardToFinanceOrHold(app, actor, action, comment, remark);
            case FINANCE -> workflow.approveOrHold(app, actor, action, comment, remark);
            case FIELD -> throw new IllegalStateException("FIELD is not a decision level");
        };
    }

    private void validateDecision(DecisionRequest req, VerificationLevel level) {
        boolean needsComment = req.decision() != VerificationDecision.APPROVE;
        if (needsComment && (req.comment() == null || req.comment().trim().length() < 10)) {
            throw new BadRequestException("COMMENT_REQUIRED", "A comment of at least 10 characters is required to "
                    + req.decision().name().toLowerCase());
        }
        if (req.decision() == VerificationDecision.REJECT && (req.publicRemark() == null || req.publicRemark().isBlank())) {
            throw new BadRequestException("PUBLIC_REMARK_REQUIRED", "A public remark for the beneficiary is required to reject");
        }
        if (req.approvedAmount() != null && (level != VerificationLevel.DISTRICT || req.decision() != VerificationDecision.APPROVE)) {
            throw new BusinessRuleException("DECISION_NOT_ALLOWED", "approvedAmount can only be set on a DISTRICT approval");
        }
        if (level == VerificationLevel.FINANCE && req.decision() == VerificationDecision.RETURN) {
            throw new BusinessRuleException("DECISION_NOT_ALLOWED", "Finance cannot return an application");
        }
    }

    /** BR-SOD-1: one user acts at one level per application (repeat at the same level is fine). */
    private void requireNotActedElsewhere(Application app, ActorContext actor, VerificationLevel level) {
        Set<VerificationLevel> actedAt = steps.findByApplicationIdOrderByCreatedAtAsc(app.getId()).stream()
                .filter(s -> s.getOfficerId().equals(actor.userId())).map(VerificationStep::getLevel)
                .collect(Collectors.toCollection(() -> EnumSet.noneOf(VerificationLevel.class)));
        if (reports.existsByApplicationIdAndFieldOfficerId(app.getId(), actor.userId())) actedAt.add(VerificationLevel.FIELD);
        actedAt.remove(level);
        if (!actedAt.isEmpty()) {
            throw new SeparationOfDutiesException("You already acted on this application at level " + actedAt.iterator().next());
        }
    }

    // ── Reads ───────────────────────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<FieldReportResponse> fieldReports(UUID applicationId, ActorContext actor) {
        Application app = load(applicationId);
        access.requireView(app, actor);
        if (actor.hasRole(BENEFICIARY)) return List.of();
        List<FieldReport> list = reports.findByApplicationIdOrderByReportNoAsc(applicationId);
        Map<UUID, List<UUID>> photoMap = photos.findByFieldReportIdIn(list.stream().map(FieldReport::getId).toList())
                .stream().collect(Collectors.groupingBy(FieldReportPhoto::getFieldReportId,
                        Collectors.mapping(FieldReportPhoto::getFileId, Collectors.toList())));
        return list.stream().map(r -> toResponse(r, photoMap.getOrDefault(r.getId(), List.of()))).toList();
    }

    @Transactional(readOnly = true)
    public List<VerificationStepResponse> steps(UUID applicationId, ActorContext actor) {
        Application app = load(applicationId);
        access.requireView(app, actor);
        if (actor.hasRole(BENEFICIARY)) return List.of();
        return steps.findByApplicationIdOrderByCreatedAtAsc(applicationId).stream()
                .map(s -> new VerificationStepResponse(s.getId(), s.getLevel(), s.getDecision(), s.getOfficerId(),
                        applications.findUserName(s.getOfficerId()).orElse(null), s.getComment(), s.getPublicRemark(),
                        s.getApprovedAmount(), s.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public boolean hasFiledReport(UUID applicationId, UUID officerId) {
        return reports.existsByApplicationIdAndFieldOfficerId(applicationId, officerId);
    }

    /** Whether the actor may view a stored field-report photo. */
    @Transactional(readOnly = true)
    public boolean canViewPhoto(UUID fileId, ActorContext actor) {
        return photos.findByFileId(fileId).stream().anyMatch(p -> reports.findById(p.getFieldReportId())
                .flatMap(r -> applications.findById(r.getApplicationId()))
                .map(a -> !actor.hasRole(BENEFICIARY) && access.canView(a, actor)).orElse(false));
    }

    private FieldReportResponse toResponse(FieldReport r, List<UUID> fileIds) {
        return new FieldReportResponse(r.getId(), r.getReportNo(), r.getFieldOfficerId(),
                applications.findUserName(r.getFieldOfficerId()).orElse(null), r.getVisitDate(), r.getFinding(),
                r.getRemarks(), r.getRecommendedAmount(), fileIds, r.getCreatedAt());
    }

    private Application load(UUID id) {
        return applications.findById(id).orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
    }

    private SettingsSnapshot snapshot() {
        return new SettingsSnapshot(settings.getInt("risk.low.minScore"), settings.getMoney("risk.low.maxAmount"),
                settings.getInt("risk.medium.minScore"), settings.getMoney("risk.medium.maxAmount"));
    }

    private static String trim(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
