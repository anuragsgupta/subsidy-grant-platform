package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.application.api.*;
import com.govgrants.subsidygrant.application.mapper.ApplicationMapper;
import com.govgrants.subsidygrant.application.repository.ApplicationStatusHistoryRepository;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.*;
import com.govgrants.subsidygrant.eligibility.domain.*;
import com.govgrants.subsidygrant.eligibility.repository.EligibilityResultRepository;
import com.govgrants.subsidygrant.eligibility.service.EligibilityEvaluator;
import com.govgrants.subsidygrant.eligibility.service.RiskTierPolicy;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.entity.Beneficiary;
import com.govgrants.subsidygrant.entity.Scheme;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.enums.SchemeStatus;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.repository.BeneficiaryRepository;
import com.govgrants.subsidygrant.repository.SchemeRepository;
import com.govgrants.subsidygrant.scheme.domain.SchemeCriterion;
import com.govgrants.subsidygrant.scheme.repository.SchemeCriterionRepository;
import com.govgrants.subsidygrant.scheme.service.BudgetService;
import com.govgrants.subsidygrant.user.repository.RegionRepository;
import com.govgrants.subsidygrant.user.service.SettingsCacheService;
import com.govgrants.subsidygrant.verification.domain.VerificationLevel;
import com.govgrants.subsidygrant.verification.repository.FieldReportRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;
import static com.govgrants.subsidygrant.application.service.ApplicationSpecifications.*;

/** Application submission, scoring, routing, lookups and admin workflow actions (REQ-APP-*). */
@Service
@Transactional
public class ApplicationService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private final ApplicationRepository applicationRepository;
    private final BeneficiaryRepository beneficiaryRepository;
    private final SchemeRepository schemeRepository;
    private final SchemeCriterionRepository criterionRepository;
    private final EligibilityResultRepository eligibilityResultRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final FieldReportRepository fieldReportRepository;
    private final RegionRepository regionRepository;
    private final EligibilityEvaluator eligibilityEvaluator;
    private final RiskTierPolicy riskTierPolicy;
    private final SettingsCacheService settings;
    private final ApplicationMapper mapper;
    private final ApplicationAccessService access;
    private final ApplicationWorkflowService workflow;
    private final BudgetService budgetService;
    private final NotificationService notifications;

    public ApplicationService(ApplicationRepository applicationRepository, BeneficiaryRepository beneficiaryRepository,
                              SchemeRepository schemeRepository, SchemeCriterionRepository criterionRepository,
                              EligibilityResultRepository eligibilityResultRepository,
                              ApplicationStatusHistoryRepository historyRepository,
                              FieldReportRepository fieldReportRepository, RegionRepository regionRepository,
                              EligibilityEvaluator eligibilityEvaluator, RiskTierPolicy riskTierPolicy,
                              SettingsCacheService settings, ApplicationMapper mapper, ApplicationAccessService access,
                              ApplicationWorkflowService workflow, BudgetService budgetService,
                              NotificationService notifications) {
        this.applicationRepository = applicationRepository;
        this.beneficiaryRepository = beneficiaryRepository;
        this.schemeRepository = schemeRepository;
        this.criterionRepository = criterionRepository;
        this.eligibilityResultRepository = eligibilityResultRepository;
        this.historyRepository = historyRepository;
        this.fieldReportRepository = fieldReportRepository;
        this.regionRepository = regionRepository;
        this.eligibilityEvaluator = eligibilityEvaluator;
        this.riskTierPolicy = riskTierPolicy;
        this.settings = settings;
        this.mapper = mapper;
        this.access = access;
        this.workflow = workflow;
        this.budgetService = budgetService;
        this.notifications = notifications;
    }

    // ── Create / submit ─────────────────────────────────────────────────────────────────────────

    public ApplicationResponse create(CreateApplicationRequest request, ActorContext actor) {
        access.requireRole(actor, BENEFICIARY, ADMIN);
        Beneficiary beneficiary = resolveBeneficiary(request.getBeneficiaryId(), actor);
        Scheme scheme = schemeRepository.findById(request.getSchemeId())
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + request.getSchemeId()));
        if (scheme.getStatus() != SchemeStatus.OPEN) {
            throw new BusinessRuleException("SCHEME_NOT_OPEN", "Applications can only be submitted for OPEN schemes");
        }
        LocalDate today = LocalDate.now(IST);
        if (today.isBefore(scheme.getStartDate()) || today.isAfter(scheme.getEndDate())) {
            throw new BusinessRuleException("SCHEME_WINDOW_CLOSED", "The scheme is not accepting applications today");
        }
        if (request.getRequestedAmount().compareTo(scheme.getMinGrantAmount()) < 0
                || request.getRequestedAmount().compareTo(scheme.getMaxGrantAmount()) > 0) {
            throw new BusinessRuleException("AMOUNT_OUT_OF_RANGE", "Requested amount must be between "
                    + scheme.getMinGrantAmount() + " and " + scheme.getMaxGrantAmount());
        }
        if (applicationRepository.existsActiveSubmission(beneficiary.getId(), scheme.getId(), ApplicationStatus.TERMINAL)) {
            throw new DuplicateResourceException("An active application already exists for this beneficiary and scheme");
        }
        String ref = request.getReferenceNo() == null || request.getReferenceNo().isBlank()
                ? generateReference() : request.getReferenceNo().trim();
        if (applicationRepository.existsByReferenceNo(ref)) {
            throw new DuplicateResourceException("Reference number already exists: " + ref);
        }
        Application app = new Application();
        app.setBeneficiary(beneficiary);
        app.setScheme(scheme);
        app.setReferenceNo(ref);
        app.setRequestedAmount(request.getRequestedAmount());
        app.setRegionId(regionIdFor(beneficiary));
        app.setStatus(ApplicationStatus.DRAFT);
        app = applicationRepository.save(app);
        if (request.getSubmit() == null || request.getSubmit()) {
            return view(submit(app, actor), actor);
        }
        return view(app, actor);
    }

    public ApplicationResponse submit(UUID id, ActorContext actor) {
        Application app = load(id);
        if (!(actor.hasRole(ADMIN) || access.isOwner(app, actor))) throw new ResourceNotFoundException("Application not found: " + id);
        return view(submit(app, actor), actor);
    }

    /** DRAFT → SUBMITTED, score (BR-ELG), tier (BR-RISK), then AUTO_REJECTED or route to a field officer. */
    private Application submit(Application app, ActorContext actor) {
        if (app.getStatus() != ApplicationStatus.DRAFT) {
            throw new ConflictException("INVALID_STATUS_TRANSITION", "Only DRAFT applications can be submitted");
        }
        if (app.getRegionId() == null) app.setRegionId(regionIdFor(app.getBeneficiary()));
        app.setSubmittedAt(Instant.now());
        workflow.transition(app, ApplicationStatus.SUBMITTED, actor, "SUBMIT", "Application submitted", "Application received");

        EligibilityOutcome outcome = score(app);
        if (outcome.autoRejected()) {
            String reason = "Mandatory eligibility criteria not met: " + String.join(", ", outcome.failedMandatoryDescriptions());
            return workflow.transition(app, ApplicationStatus.AUTO_REJECTED, null, "AUTO_REJECT", reason, reason);
        }
        app.setRiskTier(riskTierPolicy.determine(outcome.score(), app.getRequestedAmount(), snapshot()));
        routeToFieldOfficer(app);
        return app;
    }

    private EligibilityOutcome score(Application app) {
        Beneficiary b = app.getBeneficiary();
        int age = b.getDateOfBirth() == null ? 0 : Period.between(b.getDateOfBirth(), LocalDate.now(IST)).getYears();
        BeneficiaryAttributes attributes = new BeneficiaryAttributes(age, b.getAnnualIncome(), b.getLandHoldingAcres(),
                b.getGender(), b.getSocialCategory(), b.getIsDisabled(), b.getBeneficiaryType(), b.getRegionCode());
        List<SchemeCriterion> criteria = criterionRepository.findBySchemeIdOrderByCreatedAtAsc(app.getScheme().getId());
        EligibilityOutcome outcome = eligibilityEvaluator.evaluate(attributes, criteria);
        app.setEligibilityScore(outcome.score());
        outcome.criterionResults().forEach(r -> eligibilityResultRepository.save(EligibilityResult.builder()
                .applicationId(app.getId()).criterionId(r.criterionId()).passed(r.passed())
                .pointsAwarded(r.pointsAwarded()).beneficiaryValue(r.beneficiaryValue()).build()));
        return outcome;
    }

    /** BR-ROUTE-1/2: auto-assign, or leave SUBMITTED and notify admins. */
    private void routeToFieldOfficer(Application app) {
        Optional<UUID> officer = app.getRegionId() == null ? Optional.empty()
                : applicationRepository.pickFieldOfficer(app.getRegionId());
        if (officer.isPresent()) {
            assignTo(app, officer.get(), null, "AUTO_ASSIGN");
        } else {
            applicationRepository.save(app);
            workflow.note(app, null, "ASSIGNMENT_PENDING", "No active field officer available in the application's district");
            notifications.notifyRole(ADMIN, null, "ASSIGNMENT_PENDING", "Field officer assignment needed",
                    "Application " + app.getReferenceNo() + " has no field officer available",
                    "/admin/applications/" + app.getId());
        }
    }

    private void assignTo(Application app, UUID officerId, ActorContext actor, String action) {
        app.setAssignedFieldOfficerId(officerId);
        app.setAssignedAt(Instant.now());
        String name = applicationRepository.findUserName(officerId).orElse("field officer");
        if (app.getStatus() == ApplicationStatus.SUBMITTED) {
            workflow.transition(app, ApplicationStatus.FIELD_PENDING, actor, action, "Assigned to " + name,
                    "Assigned for field verification");
        } else {
            applicationRepository.save(app);
            workflow.note(app, actor, "REASSIGN", "Reassigned to " + name);
            notifications.notifyUser(officerId, "FIELD_ASSIGNMENT", "Field verification assigned",
                    "Application " + app.getReferenceNo() + " needs a site visit", "/field/applications/" + app.getId());
        }
    }

    // ── Admin actions ───────────────────────────────────────────────────────────────────────────

    /** REQ-APP-08: SUBMITTED (scores first if needed) or FIELD_PENDING with no report in this cycle. */
    public ApplicationResponse assign(UUID id, UUID officerId, ActorContext actor) {
        access.requireRole(actor, ADMIN);
        Application app = load(id);
        if (app.getStatus() != ApplicationStatus.SUBMITTED && app.getStatus() != ApplicationStatus.FIELD_PENDING) {
            throw new ConflictException("INVALID_STATUS_TRANSITION", "Field officers can only be assigned in SUBMITTED or FIELD_PENDING");
        }
        if (!applicationRepository.isActiveFieldOfficerInRegion(officerId, app.getRegionId())) {
            throw new BusinessRuleException("INVALID_FIELD_OFFICER", "Officer must be an active field officer in the application's district");
        }
        if (app.getStatus() == ApplicationStatus.SUBMITTED && app.getEligibilityScore() == null) {
            EligibilityOutcome outcome = score(app);
            if (outcome.autoRejected()) {
                String reason = "Mandatory eligibility criteria not met: " + String.join(", ", outcome.failedMandatoryDescriptions());
                return view(workflow.transition(app, ApplicationStatus.AUTO_REJECTED, null, "AUTO_REJECT", reason, reason), actor);
            }
            app.setRiskTier(riskTierPolicy.determine(outcome.score(), app.getRequestedAmount(), snapshot()));
        }
        assignTo(app, officerId, actor, "ASSIGN");
        return view(app, actor);
    }

    /** REQ-APP-07: re-run the budget check and continue to the remembered status (T17/T18). */
    public ApplicationResponse resume(UUID id, ActorContext actor) {
        access.requireRole(actor, ADMIN);
        Application app = load(id);
        if (app.getStatus() != ApplicationStatus.BUDGET_HOLD) {
            throw new ConflictException("INVALID_STATUS_TRANSITION", "Application is not on budget hold");
        }
        ApplicationStatus resumeTo = app.getBudgetHoldResumeStatus() == null
                ? ApplicationStatus.FINANCE_REVIEW : app.getBudgetHoldResumeStatus();
        var amount = app.getApprovedAmount() != null ? app.getApprovedAmount() : app.getRequestedAmount();
        if (resumeTo == ApplicationStatus.APPROVED) {
            if (!budgetService.tryCommit(app.getScheme().getId(), app.getRegionId(), amount)) {
                throw new BusinessRuleException("BUDGET_INSUFFICIENT", "Budget is still insufficient for this application");
            }
            app.setApprovedAmount(amount);
            workflow.transition(app, ApplicationStatus.APPROVED, actor, "RESUME", "Resumed after budget hold",
                    "Your application has been approved");
        } else {
            if (!budgetService.hasRemaining(app.getScheme().getId(), app.getRegionId(), amount)) {
                throw new BusinessRuleException("BUDGET_INSUFFICIENT", "Budget is still insufficient for this application");
            }
            workflow.transition(app, ApplicationStatus.FINANCE_REVIEW, actor, "RESUME", "Resumed after budget hold", null);
        }
        return view(app, actor);
    }

    // ── Escalation ──────────────────────────────────────────────────────────────────────────────

    private static final Set<ApplicationStatus> ESCALATABLE = EnumSet.of(ApplicationStatus.SUBMITTED,
            ApplicationStatus.FIELD_PENDING, ApplicationStatus.DISTRICT_REVIEW, ApplicationStatus.SECOND_REVIEW,
            ApplicationStatus.FINANCE_REVIEW, ApplicationStatus.BUDGET_HOLD);

    public ApplicationResponse escalate(UUID id, String comment, ActorContext actor) {
        access.requireRole(actor, ADMIN, DISTRICT_OFFICER, FINANCE_APPROVER);
        Application app = load(id);
        access.requireScope(app, actor);
        if (!ESCALATABLE.contains(app.getStatus())) {
            throw new ConflictException("INVALID_ESCALATION_STATE", "Only pending applications can be escalated");
        }
        if (comment == null || comment.isBlank()) throw new BadRequestException("COMMENT_REQUIRED", "A comment is required");
        escalateOne(app, comment.trim(), actor);
        return view(app, actor);
    }

    /** Scheduled: escalate applications waiting longer than workflow.escalationDays. */
    public int escalateOverdueApplications() {
        int days = settings.getInt("workflow.escalationDays");
        Instant cutoff = Instant.now().minus(Duration.ofDays(days));
        int count = 0;
        for (Application app : applicationRepository.findPendingBefore(ESCALATABLE, cutoff)) {
            if (app.getEscalatedAt() == null) {
                escalateOne(app, "Automatically escalated after " + days + " days without action", null);
                count++;
            }
        }
        return count;
    }

    private void escalateOne(Application app, String comment, ActorContext actor) {
        if (app.getEscalatedAt() != null) return;
        app.setEscalatedAt(Instant.now());
        app.setEscalationCount(app.getEscalationCount() + 1);
        applicationRepository.save(app);
        workflow.note(app, actor, "ESCALATE", comment);
        String link = "/applications/" + app.getId();
        notifications.notifyRole(ADMIN, null, "ESCALATION", "Application escalated",
                app.getReferenceNo() + " (" + app.getStatus() + "): " + comment, "/admin" + link);
        VerificationLevel level = VerificationLevel.forStatus(app.getStatus());
        if (level == VerificationLevel.FIELD) {
            notifications.notifyUser(app.getAssignedFieldOfficerId(), "ESCALATION", "Overdue field verification",
                    app.getReferenceNo() + " has been escalated", "/field" + link);
        } else if (level == VerificationLevel.DISTRICT || level == VerificationLevel.SECOND_DISTRICT) {
            notifications.notifyRole(DISTRICT_OFFICER, app.getRegionId(), "ESCALATION", "Overdue district review",
                    app.getReferenceNo() + " has been escalated", "/district" + link);
        } else if (level == VerificationLevel.FINANCE) {
            notifications.notifyRole(FINANCE_APPROVER, null, "ESCALATION", "Overdue finance review",
                    app.getReferenceNo() + " has been escalated", "/finance" + link);
        }
    }

    // ── Reads ───────────────────────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Page<ApplicationSummaryResponse> list(ActorContext actor, Set<ApplicationStatus> statuses, UUID schemeId,
                                                 UUID beneficiaryId, String search, Pageable pageable) {
        Specification<Application> spec = scopeSpec(actor).and(statusIn(statuses)).and(scheme(schemeId))
                .and(beneficiary(beneficiaryId)).and(search(search));
        return applicationRepository.findAll(spec, pageable).map(a -> summary(a, actor));
    }

    /** Work queue: what the caller can act on right now. */
    @Transactional(readOnly = true)
    public Page<ApplicationSummaryResponse> queue(ActorContext actor, Pageable pageable) {
        Set<ApplicationStatus> statuses = switch (actor.role()) {
            case FIELD_OFFICER -> EnumSet.of(ApplicationStatus.FIELD_PENDING);
            case DISTRICT_OFFICER -> EnumSet.of(ApplicationStatus.DISTRICT_REVIEW, ApplicationStatus.SECOND_REVIEW);
            case FINANCE_APPROVER -> EnumSet.of(ApplicationStatus.FINANCE_REVIEW);
            case ADMIN -> EnumSet.of(ApplicationStatus.SUBMITTED, ApplicationStatus.BUDGET_HOLD);
            default -> EnumSet.of(ApplicationStatus.DRAFT);
        };
        return applicationRepository.findAll(scopeSpec(actor).and(statusIn(statuses)), pageable).map(a -> summary(a, actor));
    }

    private Specification<Application> scopeSpec(ActorContext actor) {
        if (actor.hasRole(ADMIN)) return all();
        if (actor.hasRole(BENEFICIARY)) return ownedBy(actor.userId());
        if (actor.hasRole(FIELD_OFFICER)) return assignedTo(actor.userId());
        return regionIn(access.listScope(actor));
    }

    @Transactional(readOnly = true)
    public ApplicationResponse get(UUID id, ActorContext actor) {
        Application app = load(id);
        access.requireView(app, actor);
        return view(app, actor);
    }

    @Transactional(readOnly = true)
    public ApplicationResponse getByReference(String ref, ActorContext actor) {
        Application app = applicationRepository.findByReferenceNo(ref)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found with reference: " + ref));
        access.requireView(app, actor);
        return view(app, actor);
    }

    @Transactional(readOnly = true)
    public List<ApplicationHistoryResponse> history(UUID id, ActorContext actor) {
        Application app = load(id);
        access.requireView(app, actor);
        boolean beneficiary = actor.hasRole(BENEFICIARY);
        return historyRepository.findByApplicationIdOrderByOccurredAtAsc(id).stream()
                .filter(h -> !beneficiary || h.getFromStatus() != h.getToStatus() || "SUBMIT".equals(h.getAction()))
                .map(h -> beneficiary
                        ? new ApplicationHistoryResponse(h.getId(), h.getFromStatus(), h.getToStatus(), h.getAction(),
                                null, null, null, null, h.getPublicRemark(), h.getOccurredAt())
                        : new ApplicationHistoryResponse(h.getId(), h.getFromStatus(), h.getToStatus(), h.getAction(),
                                h.getActorId(), h.getActorId() == null ? "System"
                                        : applicationRepository.findUserName(h.getActorId()).orElse(null),
                                h.getActorRole(), h.getComment(), h.getPublicRemark(), h.getOccurredAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EligibilityResult> eligibilityResults(UUID id, ActorContext actor) {
        Application app = load(id);
        access.requireView(app, actor);
        if (!canSeeScore(app, actor)) return List.of();
        return eligibilityResultRepository.findByApplicationId(id);
    }

    // ── Draft edits ─────────────────────────────────────────────────────────────────────────────

    public ApplicationResponse updateDraft(UUID id, UpdateApplicationRequest request, ActorContext actor) {
        Application app = loadOwnDraft(id, actor);
        Scheme scheme = app.getScheme();
        if (request.getRequestedAmount().compareTo(scheme.getMinGrantAmount()) < 0
                || request.getRequestedAmount().compareTo(scheme.getMaxGrantAmount()) > 0) {
            throw new BusinessRuleException("AMOUNT_OUT_OF_RANGE", "Requested amount is outside the scheme range");
        }
        app.setRequestedAmount(request.getRequestedAmount());
        return view(applicationRepository.save(app), actor);
    }

    public void deleteDraft(UUID id, ActorContext actor) {
        applicationRepository.delete(loadOwnDraft(id, actor));
    }

    private Application loadOwnDraft(UUID id, ActorContext actor) {
        Application app = load(id);
        if (!(actor.hasRole(ADMIN) || access.isOwner(app, actor))) throw new ResourceNotFoundException("Application not found: " + id);
        if (app.getStatus() != ApplicationStatus.DRAFT) {
            throw new ConflictException("APPLICATION_NOT_DRAFT", "Only draft applications can be edited or deleted");
        }
        return app;
    }

    // ── View building (REQ-APP-05, INV-01, INV-02) ──────────────────────────────────────────────

    private boolean canSeeScore(Application app, ActorContext actor) {
        if (actor.hasRole(BENEFICIARY)) return false;
        if (actor.hasRole(FIELD_OFFICER)) return fieldReportRepository.existsByApplicationIdAndFieldOfficerId(app.getId(), actor.userId());
        return true;
    }

    public ApplicationResponse view(Application app, ActorContext actor) {
        ApplicationResponse r = mapper.toResponse(app);
        VerificationLevel level = VerificationLevel.forStatus(app.getStatus());
        r.setCurrentLevel(level == null ? null : level.name());
        if (app.getAssignedFieldOfficerId() != null && !actor.hasRole(BENEFICIARY)) {
            r.setAssignedFieldOfficerName(applicationRepository.findUserName(app.getAssignedFieldOfficerId()).orElse(null));
        }
        if (!canSeeScore(app, actor)) {
            r.setEligibilityScore(null);
            r.setRiskTier(null);
        }
        if (actor.hasRole(BENEFICIARY)) {
            r.setDecisionComment(null);
            r.setAssignedFieldOfficerId(null);
            r.setEscalatedAt(null);
            r.setEscalationCount(0);
            r.setBudgetHoldResumeStatus(null);
        }
        r.setAvailableActions(actions(app, actor, level));
        return r;
    }

    private List<String> actions(Application app, ActorContext actor, VerificationLevel level) {
        List<String> actions = new ArrayList<>();
        ApplicationStatus s = app.getStatus();
        if (actor.hasRole(BENEFICIARY) && s == ApplicationStatus.DRAFT && access.isOwner(app, actor)) actions.add("SUBMIT");
        if (actor.hasRole(FIELD_OFFICER) && s == ApplicationStatus.FIELD_PENDING
                && actor.userId().equals(app.getAssignedFieldOfficerId())) actions.add("FIELD_REPORT");
        if (access.inScope(app, actor) && !actor.hasRole(ADMIN)) {
            if (actor.hasRole(DISTRICT_OFFICER) && (level == VerificationLevel.DISTRICT || level == VerificationLevel.SECOND_DISTRICT)) actions.add("DECIDE");
            if (actor.hasRole(FINANCE_APPROVER) && level == VerificationLevel.FINANCE) actions.add("DECIDE");
        }
        if (actor.hasRole(ADMIN)) {
            if (s == ApplicationStatus.SUBMITTED || s == ApplicationStatus.FIELD_PENDING) actions.add("ASSIGN");
            if (s == ApplicationStatus.BUDGET_HOLD) actions.add("RESUME");
        }
        if (!actor.hasRole(BENEFICIARY) && !actor.hasRole(FIELD_OFFICER) && ESCALATABLE.contains(s)
                && app.getEscalatedAt() == null && access.inScope(app, actor)) actions.add("ESCALATE");
        return actions;
    }

    private ApplicationSummaryResponse summary(Application app, ActorContext actor) {
        ApplicationSummaryResponse r = mapper.toSummaryResponse(app);
        VerificationLevel level = VerificationLevel.forStatus(app.getStatus());
        r.setCurrentLevel(level == null ? null : level.name());
        if (actor.hasRole(BENEFICIARY) || actor.hasRole(FIELD_OFFICER)) r.setRiskTier(null);
        if (actor.hasRole(BENEFICIARY)) {
            r.setAssignedFieldOfficerId(null);
            r.setEscalatedAt(null);
        }
        return r;
    }

    // ── Helpers ─────────────────────────────────────────────────────────────────────────────────

    private Beneficiary resolveBeneficiary(UUID beneficiaryId, ActorContext actor) {
        if (actor.hasRole(BENEFICIARY)) {
            Beneficiary own = beneficiaryRepository.findByUserId(actor.userId())
                    .orElseThrow(() -> new BusinessRuleException("PROFILE_REQUIRED",
                            "Create your beneficiary profile before applying"));
            if (beneficiaryId != null && !beneficiaryId.equals(own.getId())) {
                throw new AccessDeniedException("You can only apply for your own beneficiary profile");
            }
            return own;
        }
        if (beneficiaryId == null) throw new BadRequestException("BENEFICIARY_REQUIRED", "beneficiaryId is required");
        return beneficiaryRepository.findById(beneficiaryId)
                .orElseThrow(() -> new ResourceNotFoundException("Beneficiary not found: " + beneficiaryId));
    }

    private Long regionIdFor(Beneficiary b) {
        return b.getRegionCode() == null ? null
                : regionRepository.findByCode(b.getRegionCode()).map(r -> r.getId()).orElse(null);
    }

    private String generateReference() {
        String ref;
        do {
            ref = "GSDTS-" + LocalDate.now(IST).getYear() + "-" + String.format("%06d", ThreadLocalRandom.current().nextInt(1_000_000));
        } while (applicationRepository.existsByReferenceNo(ref));
        return ref;
    }

    private Application load(UUID id) {
        return applicationRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
    }

    private SettingsSnapshot snapshot() {
        return new SettingsSnapshot(settings.getInt("risk.low.minScore"), settings.getMoney("risk.low.maxAmount"),
                settings.getInt("risk.medium.minScore"), settings.getMoney("risk.medium.maxAmount"));
    }
}
