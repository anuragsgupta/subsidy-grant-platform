package com.govgrants.subsidygrant.disbursement.service;

import com.govgrants.subsidygrant.application.domain.ApplicationApprovedEvent;
import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.application.service.ApplicationWorkflowService;
import com.govgrants.subsidygrant.audit.service.AuditEntry;
import com.govgrants.subsidygrant.audit.service.AuditService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.*;
import com.govgrants.subsidygrant.compliance.domain.ComplianceFlag;
import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import com.govgrants.subsidygrant.compliance.repository.ComplianceFlagRepository;
import com.govgrants.subsidygrant.compliance.repository.ComplianceMilestoneRepository;
import com.govgrants.subsidygrant.disbursement.api.TrancheResponse;
import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;
import com.govgrants.subsidygrant.disbursement.domain.PaymentRecord;
import com.govgrants.subsidygrant.disbursement.repository.DisbursementTrancheRepository;
import com.govgrants.subsidygrant.disbursement.repository.PaymentRecordRepository;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.scheme.domain.MilestoneTemplate;
import com.govgrants.subsidygrant.scheme.repository.MilestoneTemplateRepository;
import com.govgrants.subsidygrant.scheme.service.BudgetService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;

/**
 * Staged disbursement: tranche generation on approval (BR-DSB-1), release (BR-DSB-2) and manual
 * payment confirmation (REQ-DSB-04, treasury.mode = MANUAL).
 */
@Service
@RequiredArgsConstructor
public class DisbursementService {

    private static final Set<String> CONFLICTS = Set.of("TRANCHE_NOT_PENDING", "APPLICATION_NOT_APPROVED");

    private final DisbursementTrancheRepository trancheRepository;
    private final PaymentRecordRepository paymentRepository;
    private final ComplianceMilestoneRepository milestoneRepository;
    private final ComplianceFlagRepository flagRepository;
    private final MilestoneTemplateRepository templateRepository;
    private final ApplicationRepository applicationRepository;
    private final ApplicationAccessService access;
    private final ApplicationWorkflowService workflow;
    private final BudgetService budgetService;
    private final NotificationService notifications;
    private final AuditService auditService;

    /** Runs inside the approval transaction (BR-BUD-6): a failure here rolls the approval back. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    @Transactional
    public void onApplicationApproved(ApplicationApprovedEvent event) {
        Application app = event.application();
        if (trancheRepository.existsByApplicationId(app.getId())) return;
        generate(app);
        List<Map<String, Object>> plan = trancheRepository.findByApplicationIdOrderBySequenceAsc(app.getId()).stream()
                .map(t -> Map.<String, Object>of("sequence", t.getSequence(), "amount", t.getAmount(), "scheduledAt", t.getScheduledAt().toString()))
                .toList();
        AuditEntry entry = new AuditEntry("DISBURSEMENT_SCHEDULED", "APPLICATION", app.getId().toString(), app.getReferenceNo(),
                null, Map.of("tranches", plan), plan.size() + " tranche(s) scheduled");
        if (event.actor() != null && event.actor().userId() != null) auditService.record(entry, event.actor());
        else auditService.recordSystem(entry);
    }

    /** One tranche + milestone per template; due dates accumulate (approval + Σ due_days). */
    @Transactional
    public void generate(Application app) {
        List<MilestoneTemplate> templates = templateRepository.findBySchemeIdOrderBySequenceAsc(app.getScheme().getId());
        BigDecimal approved = (app.getApprovedAmount() == null ? app.getRequestedAmount() : app.getApprovedAmount())
                .setScale(2, RoundingMode.HALF_UP);
        List<BigDecimal> amounts = calculateTrancheAmounts(approved,
                templates.stream().map(MilestoneTemplate::getTranchePercentage).toList());
        Instant now = Instant.now();
        int days = 0;
        for (int i = 0; i < amounts.size(); i++) {
            MilestoneTemplate tpl = i < templates.size() ? templates.get(i) : null;
            days += tpl == null ? 90 : tpl.getDueDays();
            Instant due = now.plus(days, ChronoUnit.DAYS);
            DisbursementTranche tranche = trancheRepository.save(DisbursementTranche.builder().application(app)
                    .sequence(i + 1).amount(amounts.get(i)).scheduledAt(due).build());
            milestoneRepository.save(ComplianceMilestone.builder().application(app).tranche(tranche).sequence(i + 1)
                    .name(tpl == null ? "Utilization evidence" : tpl.getName())
                    .description(tpl == null ? "Submit evidence of grant utilization" : tpl.getDescription())
                    .dueAt(due).build());
        }
    }

    /** planned(n) = round(total × pct/100, 2) for n &lt; N; the last tranche takes the remainder (BR-DSB-1). */
    public static List<BigDecimal> calculateTrancheAmounts(BigDecimal approvedAmount, List<BigDecimal> percentages) {
        BigDecimal total = approvedAmount.setScale(2, RoundingMode.HALF_UP);
        if (percentages.isEmpty()) return List.of(total);
        BigDecimal sum = BigDecimal.ZERO.setScale(2);
        List<BigDecimal> amounts = new ArrayList<>();
        for (int i = 0; i < percentages.size(); i++) {
            BigDecimal amount = i == percentages.size() - 1 ? total.subtract(sum)
                    : total.multiply(percentages.get(i)).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
            amounts.add(amount);
            sum = sum.add(amount);
        }
        return amounts;
    }

    @Transactional
    public TrancheResponse release(UUID trancheId, ActorContext actor) {
        access.requireRole(actor, FINANCE_APPROVER);
        DisbursementTranche t = tranche(trancheId);
        access.requireScope(t.getApplication(), actor);
        String blocker = blocker(t);
        if (blocker != null) {
            String msg = "Tranche " + t.getSequence() + " cannot be released: " + blocker;
            throw CONFLICTS.contains(blocker) ? new ConflictException(blocker, msg) : new BusinessRuleException(blocker, msg);
        }
        ComplianceMilestone m = milestoneRepository.findByTrancheId(t.getId()).orElseThrow();
        if (actor.userId().equals(m.getVerifiedBy())) {
            throw new SeparationOfDutiesException("The user who verified the milestone cannot release its tranche");
        }
        t.setStatus(DisbursementTranche.Status.RELEASED);
        t.setReleasedAt(Instant.now());
        t.setReleasedBy(actor.userId());
        trancheRepository.save(t);
        workflow.note(t.getApplication(), actor, "TRANCHE_RELEASED", "Tranche " + t.getSequence() + " released");
        auditTranche("TRANCHE_RELEASED", t, DisbursementTranche.Status.PENDING, Map.of("amount", t.getAmount()), actor);
        return toResponse(t);
    }

    /** Manual treasury confirmation: PAID, budget moves committed → disbursed, last tranche closes the application. */
    @Transactional
    public TrancheResponse confirmPayment(UUID trancheId, String treasuryReference, ActorContext actor) {
        access.requireRole(actor, FINANCE_APPROVER);
        DisbursementTranche t = tranche(trancheId);
        Application app = t.getApplication();
        access.requireScope(app, actor);
        if (t.getStatus() != DisbursementTranche.Status.RELEASED) {
            throw new ConflictException("TRANCHE_NOT_RELEASED", "Release the tranche before confirming payment");
        }
        if (treasuryReference == null || treasuryReference.isBlank()) {
            throw new BadRequestException("TREASURY_REFERENCE_REQUIRED", "A treasury reference is required");
        }
        Instant now = Instant.now();
        t.setStatus(DisbursementTranche.Status.PAID);
        t.setTreasuryReference(treasuryReference.trim());
        t.setPaidAt(now);
        t.setPaidBy(actor.userId());
        trancheRepository.save(t);
        paymentRepository.save(PaymentRecord.builder().tranche(t).application(app).amount(t.getAmount())
                .treasuryReference(treasuryReference.trim()).paidAt(now).enteredBy(actor.userId()).build());
        budgetService.recordPayment(app.getScheme().getId(), app.getRegionId(), t.getAmount(), t.getAmount());
        auditTranche("TRANCHE_PAID", t, DisbursementTranche.Status.RELEASED,
                Map.of("amount", t.getAmount(), "treasuryReference", t.getTreasuryReference()), actor);
        boolean allPaid = trancheRepository.findByApplicationIdOrderBySequenceAsc(app.getId()).stream()
                .filter(x -> x.getStatus() != DisbursementTranche.Status.CANCELLED)
                .allMatch(x -> x.getStatus() == DisbursementTranche.Status.PAID);
        if (allPaid && app.getStatus() == ApplicationStatus.APPROVED) {
            workflow.transition(app, ApplicationStatus.CLOSED, null, "CLOSE", "All tranches paid", "Grant fully disbursed");
        } else {
            workflow.note(app, actor, "TRANCHE_PAID", "Tranche " + t.getSequence() + " paid, ref " + treasuryReference.trim());
        }
        var user = app.getBeneficiary().getUser();
        notifications.notifyUser(user == null ? null : user.getId(), "PAYMENT_CONFIRMED", "Payment confirmed",
                "Tranche " + t.getSequence() + " of " + app.getReferenceNo() + " has been paid", "/portal/disbursements");
        return toResponse(t);
    }

    @Transactional(readOnly = true)
    public List<TrancheResponse> schedule(UUID applicationId, ActorContext actor) {
        Application app = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + applicationId));
        access.requireView(app, actor);
        return trancheRepository.findByApplicationIdOrderBySequenceAsc(applicationId).stream().map(this::toResponse).toList();
    }

    /** Finance / district / admin work list across applications, limited to the caller's regions. */
    @Transactional(readOnly = true)
    public List<TrancheResponse> list(Set<DisbursementTranche.Status> statuses, ActorContext actor) {
        access.requireRole(actor, FINANCE_APPROVER, DISTRICT_OFFICER, ADMIN);
        List<Long> scope = access.listScope(actor);
        return trancheRepository.findScoped(statuses == null || statuses.isEmpty() ? EnumSet.allOf(DisbursementTranche.Status.class) : statuses,
                scope == null, scope == null ? List.of(-1L) : scope).stream().map(this::toResponse).toList();
    }

    /** Tranche status change in audit_log: old/new status plus a few non-PII fields. */
    private void auditTranche(String action, DisbursementTranche t, DisbursementTranche.Status from,
                              Map<String, Object> extra, ActorContext actor) {
        Map<String, Object> newValue = new HashMap<>(extra);
        newValue.put("status", t.getStatus().name());
        newValue.put("sequence", t.getSequence());
        auditService.record(new AuditEntry(action, "DISBURSEMENT_TRANCHE", t.getId().toString(),
                t.getApplication().getReferenceNo(), Map.of("status", from.name()), newValue, null), actor);
    }

    /** First BR-DSB-2 rule that fails, or null when the tranche may be released. */
    String blocker(DisbursementTranche t) {
        Application app = t.getApplication();
        if (t.getStatus() != DisbursementTranche.Status.PENDING) return "TRANCHE_NOT_PENDING";
        if (app.getStatus() != ApplicationStatus.APPROVED) return "APPLICATION_NOT_APPROVED";
        if (flagRepository.existsByApplicationIdAndStatus(app.getId(), ComplianceFlag.Status.SUSPENDED)) return "COMPLIANCE_SUSPENDED";
        boolean verified = milestoneRepository.findByTrancheId(t.getId())
                .map(m -> m.getStatus() == ComplianceMilestone.Status.VERIFIED).orElse(false);
        if (!verified) return "MILESTONE_NOT_VERIFIED";
        if (t.getSequence() > 1 && trancheRepository.findByApplicationIdAndSequence(app.getId(), t.getSequence() - 1)
                .map(p -> p.getStatus() != DisbursementTranche.Status.PAID).orElse(false)) return "PREVIOUS_TRANCHE_UNPAID";
        return null;
    }

    private TrancheResponse toResponse(DisbursementTranche t) {
        Application app = t.getApplication();
        Optional<ComplianceMilestone> m = milestoneRepository.findByTrancheId(t.getId());
        String blocker = blocker(t);
        return new TrancheResponse(t.getId(), app.getId(), app.getReferenceNo(), app.getBeneficiary().getFullName(),
                app.getScheme().getName(), app.getRegionId(), t.getSequence(), t.getAmount(), t.getStatus(),
                t.getScheduledAt(), t.getTreasuryReference(), t.getReleasedAt(), t.getPaidAt(),
                m.map(ComplianceMilestone::getId).orElse(null), m.map(ComplianceMilestone::getName).orElse(null),
                m.map(ComplianceMilestone::getStatus).orElse(null), blocker == null, blocker);
    }

    private DisbursementTranche tranche(UUID id) {
        return trancheRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Tranche not found: " + id));
    }
}
