package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.application.domain.ApplicationApprovedEvent;
import com.govgrants.subsidygrant.application.domain.ApplicationStatusChangedEvent;
import com.govgrants.subsidygrant.application.domain.ApplicationStatusHistory;
import com.govgrants.subsidygrant.application.repository.ApplicationStatusHistoryRepository;
import com.govgrants.subsidygrant.audit.service.AuditEntry;
import com.govgrants.subsidygrant.audit.service.AuditService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.scheme.service.BudgetService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

/**
 * ALL application status changes go through {@link #transition} (AC-APP-06.1): it validates the
 * §6.1 table, applies the change and writes status history + audit in the caller's transaction.
 */
@Service
@Transactional(propagation = Propagation.MANDATORY)
public class ApplicationWorkflowService {

    private final ApplicationTransitionPolicy policy;
    private final ApplicationRepository applicationRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final BudgetService budgetService;
    private final ApplicationEventPublisher events;

    @Autowired(required = false)
    private AuditService auditService;

    public ApplicationWorkflowService(ApplicationTransitionPolicy policy, ApplicationRepository applicationRepository,
                                      ApplicationStatusHistoryRepository historyRepository,
                                      BudgetService budgetService, ApplicationEventPublisher events) {
        this.policy = policy;
        this.applicationRepository = applicationRepository;
        this.historyRepository = historyRepository;
        this.budgetService = budgetService;
        this.events = events;
    }

    public Application transition(Application app, ApplicationStatus target, ActorContext actor,
                                  String action, String comment, String publicRemark) {
        ApplicationStatus from = app.getStatus();
        policy.require(from, target);
        Instant now = Instant.now();
        app.setStatus(target);
        app.setPendingSince(target.isTerminal() || target == ApplicationStatus.APPROVED ? null : now);
        app.setEscalatedAt(null);
        if (comment != null) app.setDecisionComment(comment);
        if (publicRemark != null && !publicRemark.isBlank()) app.setLastPublicRemark(publicRemark);
        if (actor != null && actor.userId() != null) app.setActedBy(actor.userId());
        if (target == ApplicationStatus.APPROVED || target == ApplicationStatus.REJECTED
                || target == ApplicationStatus.AUTO_REJECTED) {
            app.setDecidedAt(now);
        }
        if (target != ApplicationStatus.BUDGET_HOLD) app.setBudgetHoldResumeStatus(null);
        applicationRepository.save(app);
        writeHistory(app, from, actor, action, comment, publicRemark);
        writeAudit(app, from, actor, "APPLICATION_" + action, comment);
        var beneficiaryUser = app.getBeneficiary().getUser();
        events.publishEvent(new ApplicationStatusChangedEvent(app.getId(), app.getReferenceNo(), from, target,
                publicRemark, beneficiaryUser == null ? null : beneficiaryUser.getId(), app.getRegionId(),
                app.getAssignedFieldOfficerId()));
        if (target == ApplicationStatus.APPROVED) {
            events.publishEvent(new ApplicationApprovedEvent(app, actor));
        }
        return app;
    }

    /**
     * Final approval (T08/T14/T18): commit budget and enter APPROVED, or park in BUDGET_HOLD
     * remembering where to resume (AC-VER-02.6).
     */
    public Application approveOrHold(Application app, ActorContext actor, String action, String comment,
                                     String publicRemark) {
        BigDecimal amount = approvedAmount(app);
        app.setApprovedAmount(amount);
        if (budgetService.tryCommit(app.getScheme().getId(), app.getRegionId(), amount)) {
            return transition(app, ApplicationStatus.APPROVED, actor, action, comment,
                    publicRemark != null ? publicRemark : "Your application has been approved");
        }
        return hold(app, ApplicationStatus.APPROVED, actor, comment);
    }

    /** Budget pre-check before finance (T07/T10): FINANCE_REVIEW or BUDGET_HOLD. */
    public Application forwardToFinanceOrHold(Application app, ActorContext actor, String action, String comment,
                                              String publicRemark) {
        if (budgetService.hasRemaining(app.getScheme().getId(), app.getRegionId(), approvedAmount(app))) {
            return transition(app, ApplicationStatus.FINANCE_REVIEW, actor, action, comment, publicRemark);
        }
        return hold(app, ApplicationStatus.FINANCE_REVIEW, actor, comment);
    }

    private Application hold(Application app, ApplicationStatus resumeTo, ActorContext actor, String comment) {
        transition(app, ApplicationStatus.BUDGET_HOLD, actor, "BUDGET_HOLD",
                "Insufficient budget" + (comment == null ? "" : ": " + comment),
                "Your application is on hold pending budget availability");
        app.setBudgetHoldResumeStatus(resumeTo);
        return applicationRepository.save(app);
    }

    private static BigDecimal approvedAmount(Application app) {
        return app.getApprovedAmount() != null ? app.getApprovedAmount() : app.getRequestedAmount();
    }

    /** History entry without a status change (e.g. escalation, reassignment). */
    public void note(Application app, ActorContext actor, String action, String comment) {
        writeHistory(app, app.getStatus(), actor, action, comment, null);
        writeAudit(app, app.getStatus(), actor, "APPLICATION_" + action, comment);
    }

    private void writeHistory(Application app, ApplicationStatus from, ActorContext actor, String action,
                              String comment, String publicRemark) {
        historyRepository.save(ApplicationStatusHistory.builder()
                .applicationId(app.getId()).fromStatus(from).toStatus(app.getStatus())
                .actorId(actor == null ? null : actor.userId())
                .actorRole(actor == null ? "SYSTEM" : actor.role())
                .action(action.length() > 30 ? action.substring(0, 30) : action)
                .comment(comment).publicRemark(publicRemark).build());
    }

    private void writeAudit(Application app, ApplicationStatus from, ActorContext actor, String action, String comment) {
        if (auditService == null) return;
        Map<String, Object> newValue = new HashMap<>();
        newValue.put("status", app.getStatus().name());
        if (comment != null) newValue.put("comment", comment);
        AuditEntry entry = new AuditEntry(action, "APPLICATION", app.getId().toString(), app.getReferenceNo(),
                Map.of("status", from == null ? "" : from.name()), newValue, comment);
        if (actor != null && actor.userId() != null) auditService.record(entry, actor);
        else auditService.recordSystem(entry);
    }
}
