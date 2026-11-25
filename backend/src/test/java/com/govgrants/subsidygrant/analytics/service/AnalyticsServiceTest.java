package com.govgrants.subsidygrant.analytics.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.user.repository.RegionRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;

class AnalyticsServiceTest {

    private static final long DISTRICT = 10L;
    private static final long TALUK = 11L;

    private final NamedParameterJdbcTemplate jdbc = Mockito.mock(NamedParameterJdbcTemplate.class);
    private final RegionRepository regions = Mockito.mock(RegionRepository.class);
    private final AnalyticsService service = new AnalyticsService(jdbc, new ApplicationAccessService(regions));

    {
        Mockito.when(regions.findDescendantIds(DISTRICT)).thenReturn(List.of(DISTRICT, TALUK));
    }

    private static ActorContext actor(String role, Long... regionIds) {
        return new ActorContext(UUID.randomUUID(), role, List.of(regionIds), "corr", "127.0.0.1");
    }

    /** The single query the service ran: its SQL and parameters. */
    private record Ran(String sql, SqlParameterSource params) {}

    private Ran ran() {
        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<SqlParameterSource> params = ArgumentCaptor.forClass(SqlParameterSource.class);
        Mockito.verify(jdbc).queryForList(sql.capture(), params.capture());
        return new Ran(sql.getValue(), params.getValue());
    }

    /** Officer scoped to a district: region filter plus the district and its descendants. */
    private void assertScopedRegionFilter(String regionCol) {
        Ran r = ran();
        assertThat(r.sql()).contains(regionCol + " = :regionId").contains(regionCol + " IN (:scope)");
        assertThat(r.params().getValue("regionId")).isEqualTo(TALUK);
        assertThat(r.params().getValue("scope")).isEqualTo(List.of(DISTRICT, TALUK));
    }

    /** Admin is unscoped: region filter only. */
    private void assertAdminRegionFilter(String regionCol) {
        Ran r = ran();
        assertThat(r.sql()).contains(regionCol + " = :regionId").doesNotContain(":scope");
        assertThat(r.params().getValue("regionId")).isEqualTo(TALUK);
    }

    @Test
    void utilizationAllowsAdminAndFinanceScopedToRegion() {
        assertThatThrownBy(() -> service.utilization(null, null, actor("DISTRICT_OFFICER", DISTRICT)))
                .isInstanceOf(AccessDeniedException.class);
        service.utilization(null, TALUK, actor("FINANCE_APPROVER", DISTRICT));
        assertScopedRegionFilter("b.region_id");
    }

    @Test
    void pipelineIsAdminOnly() {
        assertThatThrownBy(() -> service.pipeline(null, null, actor("FINANCE_APPROVER", DISTRICT)))
                .isInstanceOf(AccessDeniedException.class);
        service.pipeline(null, TALUK, actor("ADMIN"));
        assertAdminRegionFilter("a.region_id");
    }

    @Test
    void turnaroundIsAdminOnly() {
        assertThatThrownBy(() -> service.turnaround(null, null, actor("DISTRICT_OFFICER", DISTRICT)))
                .isInstanceOf(AccessDeniedException.class);
        service.turnaround(null, TALUK, actor("ADMIN"));
        assertAdminRegionFilter("a.region_id");
    }

    @Test
    void complianceAllowsAdminAndDistrictOfficerScopedToRegion() {
        assertThatThrownBy(() -> service.compliance(null, null, actor("FINANCE_APPROVER", DISTRICT)))
                .isInstanceOf(AccessDeniedException.class);
        service.compliance(null, TALUK, actor("DISTRICT_OFFICER", DISTRICT));
        assertScopedRegionFilter("a.region_id");
    }

    @Test
    void demandVsBudgetIsAdminOnly() {
        assertThatThrownBy(() -> service.demandVsBudget(null, null, actor("DISTRICT_OFFICER", DISTRICT)))
                .isInstanceOf(AccessDeniedException.class);
        service.demandVsBudget(null, TALUK, actor("ADMIN"));
        assertAdminRegionFilter("b.region_id");
    }

    @Test
    void regionalAllowsAdminAndFinanceScopedToRegionWithSchemeFilter() {
        assertThatThrownBy(() -> service.regional(null, null, actor("DISTRICT_OFFICER", DISTRICT)))
                .isInstanceOf(AccessDeniedException.class);
        UUID scheme = UUID.randomUUID();
        service.regional(scheme, TALUK, actor("FINANCE_APPROVER", DISTRICT));
        assertScopedRegionFilter("x.region_id");
        assertThat(ran().sql()).contains("x.scheme_id = :schemeId");
        assertThat(ran().params().getValue("schemeId")).isEqualTo(scheme);
    }

    @Test
    void officerWithNoRegionsSeesNothing() {
        service.regional(null, null, actor("FINANCE_APPROVER"));
        assertThat(ran().params().getValue("scope")).isEqualTo(List.of(-1L));
        Mockito.verify(regions, Mockito.never()).findDescendantIds(any());
    }
}
