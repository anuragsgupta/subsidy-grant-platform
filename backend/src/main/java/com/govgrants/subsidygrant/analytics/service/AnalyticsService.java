package com.govgrants.subsidygrant.analytics.service;

import com.govgrants.subsidygrant.application.service.ApplicationAccessService;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;

/**
 * Read-only analytics (REQ-ANL-01..05). All aggregation runs in SQL; every query is limited to the
 * caller's regions and takes optional scheme / region filters.
 * shortcut: no from/to date filter and no per-status time-in-stage; add both when the dashboards need them.
 */
@Service
public class AnalyticsService {

    private static final String PENDING = "'SUBMITTED','FIELD_PENDING','DISTRICT_REVIEW','SECOND_REVIEW','FINANCE_REVIEW','BUDGET_HOLD'";

    private final NamedParameterJdbcTemplate jdbc;
    private final ApplicationAccessService access;

    public AnalyticsService(NamedParameterJdbcTemplate jdbc, ApplicationAccessService access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    /** REQ-ANL-01 (ADMIN, FA): allocated / committed / disbursed / remaining and percentages per scheme × region. */
    public List<Map<String, Object>> utilization(UUID schemeId, Long regionId, ActorContext actor) {
        access.requireRole(actor, ADMIN, FINANCE_APPROVER);
        return query("""
                SELECT s.id AS "schemeId", s.name AS "schemeName", r.id AS "regionId", r.name AS "regionName",
                       b.allocated, b.committed, b.disbursed, b.allocated - b.committed - b.disbursed AS remaining,
                       CASE WHEN b.allocated = 0 THEN 0 ELSE ROUND(b.disbursed * 100 / b.allocated, 2) END AS "utilizationPct",
                       CASE WHEN b.allocated = 0 THEN 0 ELSE ROUND((b.committed + b.disbursed) * 100 / b.allocated, 2) END AS "commitmentPct"
                FROM public.scheme_region_budget b
                JOIN public.scheme s ON s.id = b.scheme_id
                JOIN public.region r ON r.id = b.region_id
                WHERE TRUE %s
                ORDER BY s.name, r.name""", "b.scheme_id", "b.region_id", schemeId, regionId, actor);
    }

    /** REQ-ANL-02 (ADMIN): application counts per scheme × status × social category. */
    public List<Map<String, Object>> pipeline(UUID schemeId, Long regionId, ActorContext actor) {
        access.requireRole(actor, ADMIN);
        return query("""
                SELECT s.name AS "schemeName", a.status, COALESCE(b.social_category, 'UNKNOWN') AS "socialCategory",
                       COUNT(*) AS count
                FROM public.application a
                JOIN public.scheme s ON s.id = a.scheme_id
                JOIN public.beneficiary b ON b.id = a.beneficiary_id
                WHERE a.status <> 'DRAFT' %s
                GROUP BY s.name, a.status, b.social_category
                ORDER BY s.name, a.status, 3""", "a.scheme_id", "a.region_id", schemeId, regionId, actor);
    }

    /** REQ-ANL-03 (ADMIN): decision turnaround and aging per region. */
    public List<Map<String, Object>> turnaround(UUID schemeId, Long regionId, ActorContext actor) {
        access.requireRole(actor, ADMIN);
        return query("""
                SELECT r.id AS "regionId", r.name AS "regionName",
                       COALESCE(ROUND((AVG(EXTRACT(EPOCH FROM (a.decided_at - a.submitted_at)) / 86400.0)
                           FILTER (WHERE a.decided_at IS NOT NULL))::numeric, 2), 0) AS "avgDecisionDays",
                       COUNT(*) FILTER (WHERE a.status IN (%1$s)) AS "activeApplications",
                       COUNT(*) FILTER (WHERE a.status IN (%1$s) AND a.submitted_at < NOW() - make_interval(days =>
                           (SELECT value::int FROM public.system_setting WHERE key = 'analytics.agingThresholdDays'))) AS "agingApplications"
                FROM public.application a
                JOIN public.region r ON r.id = a.region_id
                WHERE a.submitted_at IS NOT NULL %%s
                GROUP BY r.id, r.name
                ORDER BY r.name""".formatted(PENDING), "a.scheme_id", "a.region_id", schemeId, regionId, actor);
    }

    /** REQ-ANL-04 (ADMIN, DO): overdue milestones and flags per region × scheme. */
    public List<Map<String, Object>> compliance(UUID schemeId, Long regionId, ActorContext actor) {
        access.requireRole(actor, ADMIN, DISTRICT_OFFICER);
        return query("""
                SELECT r.id AS "regionId", r.name AS "regionName", s.name AS "schemeName",
                       COUNT(DISTINCT m.id) FILTER (WHERE m.status = 'OVERDUE') AS "overdueMilestones",
                       COUNT(DISTINCT f.id) FILTER (WHERE f.status = 'OPEN') AS "openFlags",
                       COUNT(DISTINCT f.id) FILTER (WHERE f.status = 'SUSPENDED') AS "suspendedFlags"
                FROM public.application a
                JOIN public.region r ON r.id = a.region_id
                JOIN public.scheme s ON s.id = a.scheme_id
                LEFT JOIN public.compliance_milestone m ON m.application_id = a.id
                LEFT JOIN public.compliance_flag f ON f.application_id = a.id
                WHERE a.status IN ('APPROVED','CLOSED','TERMINATED') %s
                GROUP BY r.id, r.name, s.name
                ORDER BY r.name, s.name""", "a.scheme_id", "a.region_id", schemeId, regionId, actor);
    }

    /** REQ-ANL-05 (ADMIN): pending demand against remaining budget per scheme × region. */
    public List<Map<String, Object>> demandVsBudget(UUID schemeId, Long regionId, ActorContext actor) {
        access.requireRole(actor, ADMIN);
        return query("""
                SELECT s.id AS "schemeId", s.name AS "schemeName", r.id AS "regionId", r.name AS "regionName",
                       COUNT(a.id) AS "pendingCount", COALESCE(SUM(a.requested_amount), 0) AS "pendingAmount",
                       b.allocated - b.committed - b.disbursed AS remaining,
                       b.allocated - b.committed - b.disbursed - COALESCE(SUM(a.requested_amount), 0) AS gap
                FROM public.scheme_region_budget b
                JOIN public.scheme s ON s.id = b.scheme_id
                JOIN public.region r ON r.id = b.region_id
                LEFT JOIN public.application a ON a.scheme_id = b.scheme_id AND a.region_id = b.region_id
                     AND a.status IN (%s)
                WHERE TRUE %%s
                GROUP BY s.id, s.name, r.id, r.name, b.allocated, b.committed, b.disbursed
                ORDER BY s.name, r.name""".formatted(PENDING), "b.scheme_id", "b.region_id", schemeId, regionId, actor);
    }

    /**
     * Regional dashboard (ADMIN, FA): budget allocated / committed / disbursed / remaining summed across schemes per
     * region, plus milestone compliance. complianceRate = VERIFIED / (VERIFIED + OVERDUE) * 100, null when no
     * milestone has reached either outcome. Budget and milestones are unioned so neither inflates the other's sums.
     */
    public List<Map<String, Object>> regional(UUID schemeId, Long regionId, ActorContext actor) {
        access.requireRole(actor, ADMIN, FINANCE_APPROVER);
        return query("""
                SELECT r.id AS "regionId", r.name AS "regionName",
                       SUM(x.allocated) AS allocated, SUM(x.committed) AS committed, SUM(x.disbursed) AS disbursed,
                       SUM(x.allocated - x.committed - x.disbursed) AS remaining,
                       SUM(x.milestone) AS "totalMilestones", SUM(x.verified) AS "verifiedMilestones",
                       SUM(x.overdue) AS "overdueMilestones",
                       CASE WHEN SUM(x.verified + x.overdue) = 0 THEN NULL
                            ELSE ROUND(SUM(x.verified) * 100.0 / SUM(x.verified + x.overdue), 2) END AS "complianceRate"
                FROM (SELECT b.scheme_id, b.region_id, b.allocated, b.committed, b.disbursed,
                             0 AS milestone, 0 AS verified, 0 AS overdue
                      FROM public.scheme_region_budget b
                      UNION ALL
                      SELECT a.scheme_id, a.region_id, 0, 0, 0, 1,
                             CASE WHEN m.status = 'VERIFIED' THEN 1 ELSE 0 END,
                             CASE WHEN m.status = 'OVERDUE' THEN 1 ELSE 0 END
                      FROM public.compliance_milestone m
                      JOIN public.application a ON a.id = m.application_id) x
                JOIN public.region r ON r.id = x.region_id
                WHERE TRUE %s
                GROUP BY r.id, r.name
                ORDER BY r.name""", "x.scheme_id", "x.region_id", schemeId, regionId, actor);
    }

    /** Appends scheme/region filters and the caller's region scope (descendants included) to {@code sql}'s %s slot. */
    private List<Map<String, Object>> query(String sql, String schemeCol, String regionCol, UUID schemeId, Long regionId,
                                            ActorContext actor) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        StringBuilder where = new StringBuilder();
        if (schemeId != null) {
            where.append(" AND ").append(schemeCol).append(" = :schemeId");
            params.addValue("schemeId", schemeId);
        }
        if (regionId != null) {
            where.append(" AND ").append(regionCol).append(" = :regionId");
            params.addValue("regionId", regionId);
        }
        List<Long> scope = access.listScope(actor);
        if (scope != null) {
            where.append(" AND ").append(regionCol).append(" IN (:scope)");
            params.addValue("scope", scope);
        }
        return jdbc.queryForList(sql.formatted(where), params);
    }
}
