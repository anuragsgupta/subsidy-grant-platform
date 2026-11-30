package com.govgrants.subsidygrant.compliance.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.application.service.ApplicationWorkflowService;
import com.govgrants.subsidygrant.audit.service.AuditEntry;
import com.govgrants.subsidygrant.audit.service.AuditService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.*;
import com.govgrants.subsidygrant.compliance.api.FlagResponse;
import com.govgrants.subsidygrant.compliance.api.MilestoneResponse;
import com.govgrants.subsidygrant.compliance.domain.ComplianceFlag;
import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import com.govgrants.subsidygrant.compliance.repository.ComplianceFlagRepository;
import com.govgrants.subsidygrant.compliance.repository.ComplianceMilestoneRepository;
import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;
import com.govgrants.subsidygrant.disbursement.repository.DisbursementTrancheRepository;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.scheme.service.BudgetService;
import com.govgrants.subsidygrant.storage.domain.StoredFile;
import com.govgrants.subsidygrant.storage.service.StorageService;
import com.govgrants.subsidygrant.user.service.SettingsCacheService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;
import static com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone.Status.*;

/** Milestone evidence, verification, overdue flagging, reminders and flag actions (REQ-CMP-*, BR-CMP-*). */
@Service
public class ComplianceService {

    // SUBMITTED is excluded: evidence arrived on time, review lag is not the beneficiary's fault.
    private static final List<ComplianceMilestone.Status> OVERDUE_CANDIDATES = List.of(PENDING, REJECTED);

    private final ComplianceMilestoneRepository milestoneRepository;
    private final ComplianceFlagRepository flagRepository;
    private final DisbursementTrancheRepository trancheRepository;
    private final ApplicationRepository applicationRepository;
    private final StorageService storageService;
    private final NotificationService notifications;
    private final ApplicationAccessService access;
    private final ApplicationWorkflowService workflow;
    private final BudgetService budgetService;
    private final SettingsCacheService settings;
    private final AuditService auditService;
    private final int reminderDays;

    public ComplianceService(ComplianceMilestoneRepository milestoneRepository, ComplianceFlagRepository flagRepository,
                             DisbursementTrancheRepository trancheRepository, ApplicationRepository applicationRepository,
                             StorageService storageService, NotificationService notifications,
                             ApplicationAccessService access, ApplicationWorkflowService workflow,
                             BudgetService budgetService, SettingsCacheService settings, AuditService auditService,
                             @Value("${compliance.reminder-days:7}") int reminderDays) {
        this.milestoneRepository = milestoneRepository;
        this.flagRepository = flagRepository;
        this.trancheRepository = trancheRepository;
        this.applicationRepository = applicationRepository;
        this.storageService = storageService;
        this.notifications = notifications;
        this.access = access;
        this.workflow = workflow;
        this.budgetService = budgetService;
        this.settings = settings;
        this.auditService = auditService;
        this.reminderDays = reminderDays;
    }

    // ── Evidence and verification ───────────────────────────────────────────────────────────────

    @Transactional
    public MilestoneResponse submitEvidence(UUID milestoneId, MultipartFile file, ActorContext actor) {
        access.requireRole(actor, BENEFICIARY);
        ComplianceMilestone m = milestone(milestoneId);
        if (!access.isOwner(m.getApplication(), actor)) throw new ResourceNotFoundException("Milestone not found: " + milestoneId);
        if (m.getStatus() != PENDING && m.getStatus() != REJECTED) {
            throw new ConflictException("MILESTONE_NOT_OPEN", "Evidence can only be submitted while the milestone is PENDING or REJECTED");
        }
        StoredFile stored = storageService.store(file, StorageService.DOCUMENTS, "compliance-evidence", actor.userId());
        m.setEvidenceFile(stored);
        m.setSubmittedAt(Instant.now());
        m.setStatus(SUBMITTED);
        m.setRejectionReason(null);
        notifications.notifyRole(DISTRICT_OFFICER, m.getApplication().getRegionId(), "COMPLIANCE_EVIDENCE",
                "Evidence submitted", "Evidence for " + m.getName() + " on " + m.getApplication().getReferenceNo(),
                "/district/compliance");
        return MilestoneResponse.of(milestoneRepository.save(m));
    }

    @Transactional
    public MilestoneResponse review(UUID milestoneId, boolean verified, String reason, ActorContext actor) {
        access.requireRole(actor, DISTRICT_OFFICER);
        ComplianceMilestone m = milestone(milestoneId);
        Application app = m.getApplication();
        access.requireScope(app, actor);
        if (m.getStatus() != SUBMITTED) throw new ConflictException("MILESTONE_NOT_SUBMITTED", "Evidence has not been submitted");
        ComplianceMilestone.Status from = m.getStatus();
        if (verified) {
            m.setStatus(VERIFIED);
            m.setVerifiedAt(Instant.now());
            m.setVerifiedBy(actor.userId());
            m.setRejectionReason(null);
            notifications.notifyRole(FINANCE_APPROVER, null, "TRANCHE_RELEASABLE", "Tranche ready for release",
                    app.getReferenceNo() + ": " + m.getName() + " verified", "/finance/disbursements");
        } else {
            if (reason == null || reason.isBlank()) throw new BadRequestException("REASON_REQUIRED", "A rejection reason is required");
            m.setStatus(REJECTED);
            m.setRejectionReason(reason.trim());
        }
        auditService.record(new AuditEntry(verified ? "MILESTONE_VERIFIED" : "MILESTONE_REJECTED", "COMPLIANCE_MILESTONE",
                m.getId().toString(), app.getReferenceNo(), Map.of("status", from.name()),
                Map.of("status", m.getStatus().name()), verified ? null : reason.trim()), actor);
        var user = app.getBeneficiary().getUser();
        notifications.notifyUser(user == null ? null : user.getId(), "COMPLIANCE_REVIEW",
                verified ? "Milestone verified" : "Evidence rejected",
                m.getName() + (verified ? " was verified" : " was rejected: " + reason.trim()), "/portal/compliance");
        return MilestoneResponse.of(milestoneRepository.save(m));
    }

    // ── Daily job: overdue flags + reminders ────────────────────────────────────────────────────

    // shortcut: no ShedLock, so run a single backend instance; add @SchedulerLock before scaling out.
    @Scheduled(cron = "${compliance.overdue-cron:0 0 1 * * *}", zone = "Asia/Kolkata")
    public void scheduledOverdueCheck() {
        Instant now = Instant.now();
        runOverdueCheck(now);
        sendReminders(now);
    }

    /** BR-CMP-1: PENDING/REJECTED milestones past due + graceDays become OVERDUE with one flag each (idempotent per day). */
    @Transactional
    public int runOverdueCheck(Instant now) {
        Instant start = LocalDate.ofInstant(now, ZoneOffset.UTC).atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant cutoff = now.minus(settings.getInt("compliance.graceDays"), ChronoUnit.DAYS);
        int opened = 0;
        for (ComplianceMilestone m : milestoneRepository.findByStatusInAndDueAtBefore(OVERDUE_CANDIDATES, cutoff)) {
            m.setStatus(OVERDUE);
            milestoneRepository.save(m);
            if (flagRepository.existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(m.getId(), ComplianceFlag.Type.OVERDUE,
                    start, start.plus(1, ChronoUnit.DAYS))) continue;
            Application app = m.getApplication();
            ComplianceFlag flag = flagRepository.save(ComplianceFlag.builder().application(app).milestone(m).flagType(ComplianceFlag.Type.OVERDUE)
                    .status(ComplianceFlag.Status.OPEN).reason("Compliance milestone is overdue: " + m.getName())
                    .originalDueAt(m.getDueAt()).openedAt(now).build());
            auditService.recordSystem(new AuditEntry("COMPLIANCE_FLAG_OPENED", "COMPLIANCE_FLAG",
                    flag == null ? null : String.valueOf(flag.getId()), app.getReferenceNo(), null,
                    Map.of("status", "OPEN", "type", "OVERDUE", "milestoneId", m.getId().toString()), "Milestone overdue: " + m.getName()));
            opened++;
            notifications.notifyRoleOnce("OVERDUE-" + m.getId() + "-" + start, DISTRICT_OFFICER, app.getRegionId(),
                    "COMPLIANCE_OVERDUE", "Compliance milestone overdue",
                    app.getReferenceNo() + ": " + m.getName() + " is overdue", "/district/compliance");
            var user = app.getBeneficiary().getUser();
            notifications.notifyUserOnce("OVERDUE-BEN-" + m.getId() + "-" + start, user == null ? null : user.getId(),
                    "COMPLIANCE_OVERDUE", "Milestone overdue", m.getName() + " is overdue. Please contact your district office.",
                    "/portal/compliance");
        }
        return opened;
    }

    /** Beneficiary reminder for milestones due within compliance.reminder-days; one per milestone and due date (dedupe key). */
    @Transactional
    public int sendReminders(Instant now) {
        int sent = 0;
        for (ComplianceMilestone m : milestoneRepository.findByStatusInAndDueAtBetween(List.of(PENDING, REJECTED),
                now, now.plus(reminderDays, ChronoUnit.DAYS))) {
            var user = m.getApplication().getBeneficiary().getUser();
            if (user == null) continue;
            notifications.notifyUserOnce("DUE7-" + m.getId() + "-" + m.getDueAt().toEpochMilli(), user.getId(),
                    "COMPLIANCE_REMINDER", "Milestone due soon", m.getName() + " is due within " + reminderDays + " days",
                    "/portal/compliance");
            sent++;
        }
        return sent;
    }

    // ── Flag actions (district officer in scope, remark mandatory — BR-CMP-3) ───────────────────

    @Transactional
    public FlagResponse extend(UUID flagId, Instant newDueAt, String remark, ActorContext actor) {
        ComplianceFlag f = actionable(flagId, remark, actor, true);
        if (newDueAt == null || !newDueAt.isAfter(Instant.now())) {
            throw new BadRequestException("INVALID_DUE_DATE", "The new deadline must be in the future");
        }
        ComplianceMilestone m = f.getMilestone();
        if (m != null) {
            m.setDueAt(newDueAt);
            m.setStatus(m.getEvidenceFile() == null ? PENDING : SUBMITTED);
            milestoneRepository.save(m);
        }
        f.setExtendedDueAt(newDueAt);
        return close(f, ComplianceFlag.Type.EXTENDED, ComplianceFlag.Status.RESOLVED, remark, actor,
                Map.of("extendedDueAt", newDueAt.toString()));
    }

    /** Suspension is the flag itself: while a SUSPENDED flag exists no tranche of the application can be released. */
    @Transactional
    public FlagResponse suspend(UUID flagId, String remark, ActorContext actor) {
        ComplianceFlag f = actionable(flagId, remark, actor, false);
        return close(f, ComplianceFlag.Type.SUSPENDED, ComplianceFlag.Status.SUSPENDED, remark, actor, Map.of());
    }

    /** T20: application TERMINATED through the workflow, unpaid tranches cancelled, committed budget released (BR-BUD-7). */
    @Transactional
    public FlagResponse terminate(UUID flagId, String remark, ActorContext actor) {
        ComplianceFlag f = actionable(flagId, remark, actor, false);
        Application app = f.getApplication();
        workflow.transition(app, ApplicationStatus.TERMINATED, actor, "TERMINATE", remark.trim(),
                "Your grant has been terminated due to non-compliance");
        BigDecimal released = BigDecimal.ZERO;
        int cancelled = 0;
        for (DisbursementTranche t : trancheRepository.findByApplicationIdOrderBySequenceAsc(app.getId())) {
            if (t.getStatus() == DisbursementTranche.Status.PENDING) {
                t.setStatus(DisbursementTranche.Status.CANCELLED);
                released = released.add(t.getAmount());
                cancelled++;
                trancheRepository.save(t);
            }
        }
        budgetService.release(app.getScheme().getId(), app.getRegionId(), released);
        return close(f, ComplianceFlag.Type.TERMINATED, ComplianceFlag.Status.TERMINATED, remark, actor,
                Map.of("cancelledTranches", cancelled, "releasedBudget", released));
    }

    /** The flag must be OPEN, except that a SUSPENDED one may still be extended (allowSuspended). */
    private ComplianceFlag actionable(UUID id, String remark, ActorContext actor, boolean allowSuspended) {
        access.requireRole(actor, DISTRICT_OFFICER);
        ComplianceFlag f = flagRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Compliance flag not found: " + id));
        access.requireScope(f.getApplication(), actor);
        boolean ok = f.getStatus() == ComplianceFlag.Status.OPEN
                || (allowSuspended && f.getStatus() == ComplianceFlag.Status.SUSPENDED);
        if (!ok) throw new ConflictException("FLAG_NOT_OPEN", "This flag has already been actioned");
        if (remark == null || remark.isBlank()) throw new BadRequestException("REMARK_REQUIRED", "A remark is required");
        return f;
    }

    private FlagResponse close(ComplianceFlag f, ComplianceFlag.Type type, ComplianceFlag.Status status, String remark,
                               ActorContext actor, Map<String, Object> extra) {
        Map<String, Object> oldValue = Map.of("status", f.getStatus().name(), "type", f.getFlagType().name());
        f.setFlagType(type);
        f.setStatus(status);
        f.setActionRemark(remark.trim());
        f.setActionBy(actor.userId());
        f.setResolvedAt(Instant.now());
        Map<String, Object> newValue = new HashMap<>(extra);
        newValue.put("status", status.name());
        newValue.put("type", type.name());
        auditService.record(new AuditEntry("COMPLIANCE_FLAG_" + type.name(), "COMPLIANCE_FLAG", f.getId().toString(),
                f.getApplication().getReferenceNo(), oldValue, newValue, remark.trim()), actor);
        var user = f.getApplication().getBeneficiary().getUser();
        notifications.notifyUser(user == null ? null : user.getId(), "COMPLIANCE_ACTION", "Compliance action: " + type,
                f.getApplication().getReferenceNo() + ": " + remark.trim(), "/portal/compliance");
        return FlagResponse.of(flagRepository.save(f));
    }

    // ── Reads ───────────────────────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<MilestoneResponse> forApplication(UUID applicationId, ActorContext actor) {
        Application app = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + applicationId));
        access.requireView(app, actor);
        return milestoneRepository.findByApplicationIdOrderBySequenceAsc(applicationId).stream().map(MilestoneResponse::of).toList();
    }

    /** Beneficiary: own milestones. Officers/admin: milestones in their regions. */
    @Transactional(readOnly = true)
    public List<MilestoneResponse> list(Set<ComplianceMilestone.Status> statuses, ActorContext actor) {
        Set<ComplianceMilestone.Status> st = statuses == null || statuses.isEmpty() ? EnumSet.allOf(ComplianceMilestone.Status.class) : statuses;
        if (actor.hasRole(BENEFICIARY)) return milestoneRepository.findOwned(st, actor.userId()).stream().map(MilestoneResponse::of).toList();
        access.requireRole(actor, DISTRICT_OFFICER, FINANCE_APPROVER, ADMIN);
        List<Long> scope = access.listScope(actor);
        return milestoneRepository.findScoped(st, scope == null, scope == null ? List.of(-1L) : scope).stream().map(MilestoneResponse::of).toList();
    }

    @Transactional(readOnly = true)
    public Page<FlagResponse> flags(Set<ComplianceFlag.Status> statuses, ActorContext actor, Pageable pageable) {
        access.requireRole(actor, DISTRICT_OFFICER, ADMIN);
        List<Long> scope = access.listScope(actor);
        return flagRepository.findScoped(statuses == null || statuses.isEmpty() ? EnumSet.of(ComplianceFlag.Status.OPEN, ComplianceFlag.Status.SUSPENDED) : statuses,
                scope == null, scope == null ? List.of(-1L) : scope, pageable).map(FlagResponse::of);
    }

    /** Whether the actor may download a milestone evidence file. */
    @Transactional(readOnly = true)
    public boolean canViewEvidence(UUID fileId, ActorContext actor) {
        return milestoneRepository.findByEvidenceFileId(fileId)
                .map(m -> actor.hasRole(BENEFICIARY) ? access.isOwner(m.getApplication(), actor) : access.canView(m.getApplication(), actor))
                .orElse(false);
    }

    private ComplianceMilestone milestone(UUID id) {
        return milestoneRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Milestone not found: " + id));
    }
}
