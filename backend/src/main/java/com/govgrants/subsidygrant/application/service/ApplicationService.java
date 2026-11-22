package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.application.api.ApplicationResponse;
import com.govgrants.subsidygrant.application.api.ApplicationSummaryResponse;
import com.govgrants.subsidygrant.application.api.CreateApplicationRequest;
import com.govgrants.subsidygrant.application.api.UpdateApplicationRequest;
import com.govgrants.subsidygrant.application.api.ApplicationDecisionRequest;
import com.govgrants.subsidygrant.application.api.ApplicationEscalationResponse;
import com.govgrants.subsidygrant.application.domain.ApplicationStatusHistory;
import com.govgrants.subsidygrant.application.repository.ApplicationStatusHistoryRepository;
import com.govgrants.subsidygrant.application.mapper.ApplicationMapper;
import com.govgrants.subsidygrant.common.exception.BusinessRuleException;
import com.govgrants.subsidygrant.common.exception.DuplicateResourceException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.audit.service.AuditEntry;
import com.govgrants.subsidygrant.audit.service.AuditService;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.entity.Beneficiary;
import com.govgrants.subsidygrant.entity.Scheme;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.enums.SchemeStatus;
import com.govgrants.subsidygrant.eligibility.domain.*;
import com.govgrants.subsidygrant.eligibility.repository.EligibilityResultRepository;
import com.govgrants.subsidygrant.eligibility.service.EligibilityEvaluator;
import com.govgrants.subsidygrant.eligibility.service.RiskTierPolicy;
import com.govgrants.subsidygrant.scheme.domain.SchemeCriterion;
import com.govgrants.subsidygrant.scheme.repository.SchemeCriterionRepository;
import com.govgrants.subsidygrant.user.service.SettingsCacheService;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.repository.BeneficiaryRepository;
import com.govgrants.subsidygrant.repository.SchemeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.UUID;
import java.time.LocalDate;
import java.time.Period;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.springframework.security.core.context.SecurityContextHolder;

@Service
@Transactional
public class ApplicationService {

    private final ApplicationRepository applicationRepository;
    private final BeneficiaryRepository beneficiaryRepository;
    private final SchemeRepository schemeRepository;
    private final ApplicationStatusTransitionValidator transitionValidator;
    private final ApplicationMapper applicationMapper;
    private final SchemeCriterionRepository criterionRepository;
    private final EligibilityResultRepository eligibilityResultRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final EligibilityEvaluator eligibilityEvaluator;
    private final RiskTierPolicy riskTierPolicy;
    private final SettingsCacheService settingsCacheService;

    @Autowired(required = false)
    private AuditService auditService;

    public ApplicationService(ApplicationRepository applicationRepository,
                               BeneficiaryRepository beneficiaryRepository,
                               SchemeRepository schemeRepository,
                               ApplicationStatusTransitionValidator transitionValidator,
                               ApplicationMapper applicationMapper,
                               SchemeCriterionRepository criterionRepository,
                               EligibilityResultRepository eligibilityResultRepository,
                               ApplicationStatusHistoryRepository historyRepository,
                               EligibilityEvaluator eligibilityEvaluator,
                               RiskTierPolicy riskTierPolicy,
                               SettingsCacheService settingsCacheService) {
        this.applicationRepository = applicationRepository;
        this.beneficiaryRepository = beneficiaryRepository;
        this.schemeRepository = schemeRepository;
        this.transitionValidator = transitionValidator;
        this.applicationMapper = applicationMapper;
        this.criterionRepository = criterionRepository;
        this.eligibilityResultRepository = eligibilityResultRepository;
        this.historyRepository = historyRepository;
        this.eligibilityEvaluator = eligibilityEvaluator;
        this.riskTierPolicy = riskTierPolicy;
        this.settingsCacheService = settingsCacheService;
    }

    public ApplicationResponse createApplication(CreateApplicationRequest request) {
        Beneficiary beneficiary = beneficiaryRepository.findById(request.getBeneficiaryId())
                .orElseThrow(() -> new ResourceNotFoundException("Beneficiary not found: " + request.getBeneficiaryId()));

        Scheme scheme = schemeRepository.findById(request.getSchemeId())
                .orElseThrow(() -> new ResourceNotFoundException("Scheme not found: " + request.getSchemeId()));

        if (scheme.getStatus() != SchemeStatus.OPEN) {
            throw new BusinessRuleException("SCHEME_NOT_OPEN",
                    "Applications can only be submitted for OPEN schemes");
        }

        if (request.getRequestedAmount().compareTo(scheme.getMinGrantAmount()) < 0 ||
                request.getRequestedAmount().compareTo(scheme.getMaxGrantAmount()) > 0) {
            throw new BusinessRuleException("AMOUNT_OUT_OF_RANGE",
                    "Requested amount " + request.getRequestedAmount() + " is outside scheme range ["
                            + scheme.getMinGrantAmount() + ", " + scheme.getMaxGrantAmount() + "]");
        }

        if (applicationRepository.existsByReferenceNo(request.getReferenceNo())) {
            throw new DuplicateResourceException("Reference number already exists: " + request.getReferenceNo());
        }
        if (applicationRepository.existsActiveSubmission(request.getBeneficiaryId(), request.getSchemeId(),
                Set.of(ApplicationStatus.REJECTED, ApplicationStatus.COMPLETED))) {
            throw new DuplicateResourceException("An active application already exists for this beneficiary and scheme");
        }

        Application application = new Application();
        application.setBeneficiary(beneficiary);
        application.setScheme(scheme);
        application.setReferenceNo(request.getReferenceNo());
        application.setRequestedAmount(request.getRequestedAmount());
        application.setStatus(request.getStatus() != null ? request.getStatus() : ApplicationStatus.DRAFT);

        Application saved = applicationRepository.save(application);
        if (saved.getStatus() == ApplicationStatus.SUBMITTED) {
            return submitApplication(saved.getId());
        }
        return applicationMapper.toResponse(saved);
    }

    public ApplicationResponse submitApplication(UUID id) {
        Application application = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
        transitionValidator.validate(application.getStatus(), ApplicationStatus.SUBMITTED);
        Beneficiary beneficiary = application.getBeneficiary();
        int age = beneficiary.getDateOfBirth() == null ? 0
                : Period.between(beneficiary.getDateOfBirth(), LocalDate.now()).getYears();
        BeneficiaryAttributes attributes = new BeneficiaryAttributes(age, beneficiary.getAnnualIncome(),
                beneficiary.getLandHoldingAcres(), beneficiary.getGender(), beneficiary.getSocialCategory(),
                beneficiary.getIsDisabled(), beneficiary.getBeneficiaryType(), beneficiary.getRegionCode());
        List<SchemeCriterion> criteria = criterionRepository.findBySchemeIdOrderByCreatedAtAsc(application.getScheme().getId());
        EligibilityOutcome outcome = eligibilityEvaluator.evaluate(attributes, criteria);
        application.setEligibilityScore(outcome.score());
        outcome.criterionResults().forEach(result -> eligibilityResultRepository.save(EligibilityResult.builder()
                .applicationId(application.getId()).criterionId(result.criterionId()).passed(result.passed())
                .pointsAwarded(result.pointsAwarded()).beneficiaryValue(result.beneficiaryValue()).build()));
        Instant submittedAt = Instant.now();
        application.setSubmittedAt(submittedAt);
        application.setPendingSince(submittedAt);
        ActorContext submitActor = actorContextFromSecurityContext();
        if (submitActor != null) application.setActedBy(submitActor.userId());
        ApplicationStatus fromStatus = application.getStatus();
        application.setStatus(ApplicationStatus.SUBMITTED);
        if (outcome.autoRejected()) {
            application.setStatus(ApplicationStatus.REJECTED);
            application.setPendingSince(null);
            application.setDecisionComment("Mandatory eligibility criteria failed: "
                    + String.join(", ", outcome.failedMandatoryDescriptions()));
            recordHistory(application, fromStatus, "AUTO_REJECT", application.getDecisionComment());
            recordAudit(application, fromStatus, "APPLICATION_AUTO_REJECT", application.getDecisionComment());
        } else {
            RiskTier tier = riskTierPolicy.determine(outcome.score(), application.getRequestedAmount(),
                    new SettingsSnapshot(settingsCacheService.getInt("risk.low.minScore"),
                            settingsCacheService.getMoney("risk.low.maxAmount"),
                            settingsCacheService.getInt("risk.medium.minScore"),
                            settingsCacheService.getMoney("risk.medium.maxAmount")));
            application.setRiskTier(tier);
            application.setVerificationLevel(tier == RiskTier.LOW ? "FIELD"
                    : tier == RiskTier.MEDIUM ? "DISTRICT" : "FINANCE");
            application.setStatus(ApplicationStatus.UNDER_REVIEW);
            recordHistory(application, fromStatus, "SUBMIT", "Application submitted for verification");
            recordAudit(application, fromStatus, "APPLICATION_SUBMIT", "Application submitted for verification");
        }
        return applicationMapper.toResponse(applicationRepository.save(application));
    }

    public ApplicationResponse decide(UUID id, ApplicationDecisionRequest request) {
        return decide(id, request, actorContextFromSecurityContext());
    }

    public ApplicationResponse decide(UUID id, ApplicationDecisionRequest request, ActorContext actor) {
        Application application = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
        ApplicationStatus current = application.getStatus();
        ApplicationStatus next = switch (request.getAction()) {
            case APPROVE -> switch (application.getVerificationLevel()) {
                case "FIELD" -> ApplicationStatus.FIELD_VERIFIED;
                case "DISTRICT" -> ApplicationStatus.DISTRICT_APPROVED;
                default -> ApplicationStatus.FINANCE_APPROVED;
            };
            case REJECT -> ApplicationStatus.REJECTED;
            case CLARIFICATION -> ApplicationStatus.CLARIFICATION_REQUIRED;
            case ESCALATE -> current;
        };
        if (request.getAction() == ApplicationDecisionRequest.DecisionAction.ESCALATE) {
            if (application.getEscalatedAt() == null) {
                escalate(application, request.getComment());
                if (actor != null) application.setActedBy(actor.userId());
                recordAudit(application, current, "APPLICATION_ESCALATE", request.getComment(), actor);
            }
            return applicationMapper.toResponse(applicationRepository.save(application));
        }
        transitionValidator.validate(current, next);
        application.setStatus(next);
        application.setDecisionComment(request.getComment());
        application.setPendingSince(next == ApplicationStatus.REJECTED ? null : Instant.now());
        if (actor != null) application.setActedBy(actor.userId());
        recordHistory(application, current, request.getAction().name(), request.getComment());
        recordAudit(application, current, "APPLICATION_" + request.getAction().name(), request.getComment(), actor);
        return applicationMapper.toResponse(applicationRepository.save(application));
    }

    public ApplicationEscalationResponse escalateApplication(UUID id, String comment) {
        return escalateApplication(id, comment, actorContextFromSecurityContext());
    }

    public ApplicationEscalationResponse escalateApplication(UUID id, String comment, ActorContext actor) {
        Application application = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
        if (!Set.of(ApplicationStatus.SUBMITTED, ApplicationStatus.UNDER_REVIEW,
                ApplicationStatus.ON_HOLD, ApplicationStatus.CLARIFICATION_REQUIRED).contains(application.getStatus())) {
            throw new BusinessRuleException("INVALID_ESCALATION_STATE",
                    "Only pending applications can be escalated");
        }

        if (application.getEscalatedAt() == null) {
            escalate(application, comment);
            if (actor != null) application.setActedBy(actor.userId());
            recordAudit(application, application.getStatus(), "APPLICATION_ESCALATE", comment, actor);
        }
        applicationRepository.save(application);
        return ApplicationEscalationResponse.builder().applicationId(id).status(application.getStatus())
                .escalationCount(application.getEscalationCount()).escalatedAt(application.getEscalatedAt()).build();
    }

    public int escalateOverdueApplications() {
        int days = settingsCacheService.getInt("workflow.escalationDays");
        Instant cutoff = Instant.now().minus(java.time.Duration.ofDays(days));
        List<Application> overdue = applicationRepository.findPendingBefore(
                Set.of(ApplicationStatus.SUBMITTED, ApplicationStatus.UNDER_REVIEW,
                        ApplicationStatus.ON_HOLD, ApplicationStatus.CLARIFICATION_REQUIRED), cutoff);
        int escalated = 0;
        for (Application application : overdue) {
            if (application.getEscalatedAt() == null) {
                ApplicationStatus fromStatus = application.getStatus();
                escalate(application, "Automatically escalated after " + days + " days without a decision");
                recordAudit(application, fromStatus, "APPLICATION_AUTO_ESCALATE",
                        application.getDecisionComment(), null);
                escalated++;
            }
        }
        applicationRepository.saveAll(overdue);
        return escalated;
    }

    @Transactional(readOnly = true)
    public List<ApplicationStatusHistory> history(UUID id) {
        if (!applicationRepository.existsById(id)) throw new ResourceNotFoundException("Application not found: " + id);
        return historyRepository.findByApplicationIdOrderByOccurredAtAsc(id);
    }

    private void escalate(Application application, String comment) {
        if (application.getEscalatedAt() != null) {
            return;
        }
        Instant now = Instant.now();
        application.setEscalatedAt(now);
        application.setPendingSince(now);
        application.setEscalationCount(application.getEscalationCount() + 1);
        application.setDecisionComment(comment);
        recordHistory(application, application.getStatus(), "ESCALATE", comment);
    }

    private void recordHistory(Application application, ApplicationStatus from, String action, String comment) {
        UUID actorId = null;
        Object principal = SecurityContextHolder.getContext().getAuthentication() == null
                ? null : SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (principal instanceof UUID userId) actorId = userId;
        historyRepository.save(ApplicationStatusHistory.builder().applicationId(application.getId())
                .fromStatus(from).toStatus(application.getStatus()).actorId(actorId)
                .action(action).comment(comment).build());
    }

    private void recordAudit(Application application, ApplicationStatus fromStatus,
                             String action, String comment) {
        recordAudit(application, fromStatus, action, comment, actorContextFromSecurityContext());
    }

    private void recordAudit(Application application, ApplicationStatus fromStatus,
                             String action, String comment, ActorContext actor) {
        if (auditService == null) return;
        AuditEntry entry = new AuditEntry(
                action,
                "APPLICATION",
                application.getId() == null ? null : application.getId().toString(),
                application.getReferenceNo(),
                java.util.Map.of("status", fromStatus == null ? "" : fromStatus.name()),
                java.util.Map.of("status", application.getStatus().name(), "comment", comment == null ? "" : comment),
                comment);
        if (actor != null && actor.userId() != null) {
            auditService.record(entry, actor);
        } else {
            auditService.recordSystem(entry);
        }
    }

    private ActorContext actorContextFromSecurityContext() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof UUID userId)) return null;
        String role = authentication.getAuthorities().stream()
                .findFirst()
                .map(authority -> authority.getAuthority().replaceFirst("^ROLE_", ""))
                .orElse(null);
        return new ActorContext(userId, role, List.of(), null, null);
    }

    @Transactional(readOnly = true)
    public Page<ApplicationSummaryResponse> listApplications(Pageable pageable) {
        return applicationRepository.findAll(pageable).map(applicationMapper::toSummaryResponse);
    }

    @Transactional(readOnly = true)
    public ApplicationResponse getById(UUID id) {
        return applicationMapper.toResponse(
                applicationRepository.findById(id)
                        .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id)));
    }

    @Transactional(readOnly = true)
    public ApplicationResponse getByReferenceNo(String referenceNo) {
        return applicationMapper.toResponse(
                applicationRepository.findByReferenceNo(referenceNo)
                        .orElseThrow(() -> new ResourceNotFoundException(
                                "Application not found with reference: " + referenceNo)));
    }

    @Transactional(readOnly = true)
    public Page<ApplicationSummaryResponse> listByBeneficiary(UUID beneficiaryId, Pageable pageable) {
        return applicationRepository.findByBeneficiaryId(beneficiaryId, pageable)
                .map(applicationMapper::toSummaryResponse);
    }

    @Transactional(readOnly = true)
    public Page<ApplicationSummaryResponse> listByScheme(UUID schemeId, Pageable pageable) {
        return applicationRepository.findBySchemeId(schemeId, pageable)
                .map(applicationMapper::toSummaryResponse);
    }

    public ApplicationResponse updateApplication(UUID id, UpdateApplicationRequest request) {
        Application application = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));

        Scheme scheme = application.getScheme();
        if (request.getRequestedAmount().compareTo(scheme.getMinGrantAmount()) < 0 ||
                request.getRequestedAmount().compareTo(scheme.getMaxGrantAmount()) > 0) {
            throw new BusinessRuleException("AMOUNT_OUT_OF_RANGE",
                    "Requested amount is outside scheme range");
        }

        application.setRequestedAmount(request.getRequestedAmount());
        return applicationMapper.toResponse(applicationRepository.save(application));
    }

    public ApplicationResponse updateStatus(UUID id, ApplicationStatus targetStatus) {
        Application application = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));

        transitionValidator.validate(application.getStatus(), targetStatus);
        application.setStatus(targetStatus);
        return applicationMapper.toResponse(applicationRepository.save(application));
    }

    public void deleteApplication(UUID id) {
        Application application = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
        applicationRepository.delete(application);
    }
}
