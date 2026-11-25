package com.govgrants.subsidygrant.scheme.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.audit.service.AuditEntry;
import com.govgrants.subsidygrant.audit.service.AuditService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.BadRequestException;
import com.govgrants.subsidygrant.common.exception.ConflictException;
import com.govgrants.subsidygrant.disbursement.repository.DisbursementTrancheRepository;
import com.govgrants.subsidygrant.scheme.api.MilestonePlanItem;
import com.govgrants.subsidygrant.scheme.domain.Scheme;
import com.govgrants.subsidygrant.scheme.repository.MilestoneTemplateRepository;
import com.govgrants.subsidygrant.scheme.repository.SchemeRepository;
import com.govgrants.subsidygrant.user.repository.RegionRepository;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;

class MilestonePlanServiceTest {

    private final UUID schemeId = UUID.randomUUID();
    private final SchemeRepository schemes = Mockito.mock(SchemeRepository.class);
    private final MilestoneTemplateRepository templates = Mockito.mock(MilestoneTemplateRepository.class);
    private final DisbursementTrancheRepository tranches = Mockito.mock(DisbursementTrancheRepository.class);
    private final AuditService audit = Mockito.mock(AuditService.class);
    private final MilestonePlanService service = new MilestonePlanService(schemes, templates, tranches,
            new ApplicationAccessService(Mockito.mock(RegionRepository.class)), audit);

    private static ActorContext actor(String role) {
        return new ActorContext(UUID.randomUUID(), role, List.of(), "corr", "127.0.0.1");
    }

    private static MilestonePlanItem item(int seq, String pct) {
        return new MilestonePlanItem(seq, "Milestone " + seq, new BigDecimal(pct), 30, "Photo of work");
    }

    @Test
    void percentagesNotSummingTo100AreRejected() {
        Mockito.when(schemes.findById(schemeId)).thenReturn(Optional.of(new Scheme()));
        assertThatThrownBy(() -> service.replace(schemeId, List.of(item(1, "60"), item(2, "30")), actor("ADMIN")))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("sum to exactly 100");
        Mockito.verify(templates, Mockito.never()).saveAll(any());
    }

    @Test
    void sequencesMustBeUniqueAndContiguous() {
        assertThatThrownBy(() -> MilestonePlanService.validate(List.of(item(1, "50"), item(3, "50"))))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> MilestonePlanService.validate(List.of(item(1, "50"), item(1, "50"))))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void lockedPlanReturns409() {
        Mockito.when(schemes.findById(schemeId)).thenReturn(Optional.of(new Scheme()));
        Mockito.when(tranches.existsByApplication_Scheme_Id(schemeId)).thenReturn(true);
        assertThatThrownBy(() -> service.replace(schemeId, List.of(item(1, "100")), actor("ADMIN")))
                .isInstanceOfSatisfying(ConflictException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT));
        Mockito.verify(templates, Mockito.never()).deleteBySchemeId(any());
    }

    @Test
    void nonAdminCannotWriteButFinanceCanRead() {
        assertThatThrownBy(() -> service.replace(schemeId, List.of(item(1, "100")), actor("FINANCE_APPROVER")))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.get(schemeId, actor("DISTRICT_OFFICER")))
                .isInstanceOf(AccessDeniedException.class);
        Mockito.when(schemes.findById(schemeId)).thenReturn(Optional.of(new Scheme()));
        assertThat(service.get(schemeId, actor("FINANCE_APPROVER")).items()).isEmpty();
    }

    @Test
    void validPlanReplacesTemplatesAndIsAudited() {
        Mockito.when(schemes.findById(schemeId)).thenReturn(Optional.of(new Scheme()));
        service.replace(schemeId, List.of(item(2, "40.50"), item(1, "59.50")), actor("ADMIN"));
        var order = Mockito.inOrder(templates);
        order.verify(templates).deleteBySchemeId(schemeId);
        order.verify(templates).flush();
        order.verify(templates).saveAll(any());
        Mockito.verify(audit).record(Mockito.argThat((AuditEntry e) -> e.action().equals("MILESTONE_PLAN_UPDATED")), any());
    }
}
