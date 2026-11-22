package com.govgrants.subsidygrant.compliance.service;

import com.govgrants.subsidygrant.compliance.domain.*;
import com.govgrants.subsidygrant.compliance.repository.*;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.entity.Beneficiary;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import com.govgrants.subsidygrant.storage.service.StorageService;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;

class ComplianceServiceTest {
    @Test
    void overdueJobDoesNotCreateDuplicateFlagWhenRunTwiceSameDay() {
        ComplianceMilestoneRepository milestoneRepo=Mockito.mock(ComplianceMilestoneRepository.class);
        ComplianceFlagRepository flagRepo=Mockito.mock(ComplianceFlagRepository.class);
        StorageService storage=Mockito.mock(StorageService.class);
        NotificationService notifications=Mockito.mock(NotificationService.class);
        Beneficiary beneficiary=Beneficiary.builder().id(UUID.randomUUID()).build();
        Application application=Application.builder().id(UUID.randomUUID()).referenceNo("APP-TEST").beneficiary(beneficiary).regionId(10L).build();
        ComplianceMilestone milestone=ComplianceMilestone.builder().id(UUID.randomUUID()).application(application)
                .name("Evidence").dueAt(Instant.now().minus(2,ChronoUnit.DAYS)).status(ComplianceMilestone.Status.PENDING).build();
        Mockito.when(milestoneRepo.findByStatusInAndDueAtBefore(anyList(),any(Instant.class))).thenReturn(List.of(milestone));
        Mockito.when(flagRepo.existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(any(),any(),any(),any())).thenReturn(false);
        ComplianceService service=new ComplianceService(milestoneRepo,flagRepo,storage,notifications);

        int first=service.runOverdueCheck(Instant.parse("2026-11-23T02:00:00Z"));
        Mockito.when(flagRepo.existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(any(),any(),any(),any())).thenReturn(true);
        int second=service.runOverdueCheck(Instant.parse("2026-11-23T05:00:00Z"));

        assertThat(first).isEqualTo(1);
        assertThat(second).isEqualTo(0);
        Mockito.verify(flagRepo,Mockito.times(1)).save(any(ComplianceFlag.class));
    }
}
