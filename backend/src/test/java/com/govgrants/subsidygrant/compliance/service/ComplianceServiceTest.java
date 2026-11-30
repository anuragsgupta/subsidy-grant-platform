package com.govgrants.subsidygrant.compliance.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.application.service.ApplicationWorkflowService;
import com.govgrants.subsidygrant.audit.service.AuditEntry;
import com.govgrants.subsidygrant.audit.service.AuditService;
import com.govgrants.subsidygrant.compliance.domain.ComplianceFlag;
import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import com.govgrants.subsidygrant.compliance.repository.ComplianceFlagRepository;
import com.govgrants.subsidygrant.compliance.repository.ComplianceMilestoneRepository;
import com.govgrants.subsidygrant.disbursement.repository.DisbursementTrancheRepository;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.entity.Beneficiary;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import com.govgrants.subsidygrant.repository.ApplicationRepository;
import com.govgrants.subsidygrant.scheme.service.BudgetService;
import com.govgrants.subsidygrant.storage.service.StorageService;
import com.govgrants.subsidygrant.user.service.SettingsCacheService;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;

class ComplianceServiceTest {

    private final ComplianceMilestoneRepository milestones = Mockito.mock(ComplianceMilestoneRepository.class);
    private final ComplianceFlagRepository flags = Mockito.mock(ComplianceFlagRepository.class);
    private final SettingsCacheService settings = Mockito.mock(SettingsCacheService.class);
    private final AuditService audit = Mockito.mock(AuditService.class);
    private final ComplianceService service = new ComplianceService(milestones, flags,
            Mockito.mock(DisbursementTrancheRepository.class), Mockito.mock(ApplicationRepository.class),
            Mockito.mock(StorageService.class), Mockito.mock(NotificationService.class),
            Mockito.mock(ApplicationAccessService.class), Mockito.mock(ApplicationWorkflowService.class),
            Mockito.mock(BudgetService.class), settings, audit, 7);

    private ComplianceMilestone milestone(Instant due) {
        Application app = Application.builder().id(UUID.randomUUID()).referenceNo("APP-TEST")
                .beneficiary(Beneficiary.builder().id(UUID.randomUUID()).build()).regionId(10L).build();
        return ComplianceMilestone.builder().id(UUID.randomUUID()).application(app).name("Evidence").dueAt(due)
                .status(ComplianceMilestone.Status.PENDING).build();
    }

    @Test
    void overdueJobDoesNotCreateDuplicateFlagWhenRunTwiceSameDay() {
        Mockito.when(settings.getInt("compliance.graceDays")).thenReturn(7);
        Mockito.when(milestones.findByStatusInAndDueAtBefore(anyCollection(), any(Instant.class)))
                .thenReturn(List.of(milestone(Instant.now().minus(30, ChronoUnit.DAYS))));
        Mockito.when(flags.existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(any(), any(), any(), any())).thenReturn(false);

        int first = service.runOverdueCheck(Instant.parse("2026-11-23T02:00:00Z"));
        Mockito.when(flags.existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(any(), any(), any(), any())).thenReturn(true);
        int second = service.runOverdueCheck(Instant.parse("2026-11-23T05:00:00Z"));

        assertThat(first).isEqualTo(1);
        assertThat(second).isZero();
        Mockito.verify(flags, Mockito.times(1)).save(any(ComplianceFlag.class));
        // One system audit entry per opened flag.
        Mockito.verify(audit, Mockito.times(1)).recordSystem(Mockito.argThat((AuditEntry e) ->
                e.action().equals("COMPLIANCE_FLAG_OPENED") && "APP-TEST".equals(e.referenceNo())));
    }

    @Test
    void reminderWindowComesFromProperty() {
        ComplianceService threeDays = new ComplianceService(milestones, flags,
                Mockito.mock(DisbursementTrancheRepository.class), Mockito.mock(ApplicationRepository.class),
                Mockito.mock(StorageService.class), Mockito.mock(NotificationService.class),
                Mockito.mock(ApplicationAccessService.class), Mockito.mock(ApplicationWorkflowService.class),
                Mockito.mock(BudgetService.class), settings, audit, 3);
        Instant now = Instant.parse("2026-11-23T02:00:00Z");
        threeDays.sendReminders(now);
        Mockito.verify(milestones).findByStatusInAndDueAtBetween(anyCollection(), Mockito.eq(now),
                Mockito.eq(now.plus(3, ChronoUnit.DAYS)));
    }

    @Test
    void graceDaysDelayTheOverdueCutoff() {
        Mockito.when(settings.getInt("compliance.graceDays")).thenReturn(7);
        Instant now = Instant.parse("2026-11-23T02:00:00Z");
        service.runOverdueCheck(now);
        Mockito.verify(milestones).findByStatusInAndDueAtBefore(anyCollection(), Mockito.eq(now.minus(7, ChronoUnit.DAYS)));
    }

    @Test
    void submittedMilestonePastDueStaysSubmittedWithoutFlag() {
        Mockito.when(settings.getInt("compliance.graceDays")).thenReturn(7);
        ComplianceMilestone submitted = milestone(Instant.now().minus(30, ChronoUnit.DAYS));
        submitted.setStatus(ComplianceMilestone.Status.SUBMITTED);
        // Behave like the real query: only milestones whose status is in the requested set.
        Mockito.when(milestones.findByStatusInAndDueAtBefore(anyCollection(), any(Instant.class)))
                .thenAnswer(inv -> ((Collection<?>) inv.getArgument(0)).contains(submitted.getStatus()) ? List.of(submitted) : List.of());

        assertThat(service.runOverdueCheck(Instant.now())).isZero();
        assertThat(submitted.getStatus()).isEqualTo(ComplianceMilestone.Status.SUBMITTED);
        Mockito.verify(flags, Mockito.never()).save(any(ComplianceFlag.class));
    }
}
