package com.govgrants.subsidygrant.analytics.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AnalyticsService {
    private final JdbcTemplate jdbc;

    public Map<String, Object> utilization() {
        return jdbc.queryForMap("""
            SELECT COALESCE(SUM(CASE WHEN status='PAID' THEN amount ELSE 0 END),0) AS paid_amount,
                   COALESCE(SUM(CASE WHEN status='RELEASED' THEN amount ELSE 0 END),0) AS released_unpaid_amount,
                   COALESCE(SUM(amount),0) AS scheduled_amount
            FROM public.disbursement_tranche
            """);
    }

    public Map<String, Object> compliance() {
        return jdbc.queryForMap("""
            SELECT COUNT(*) FILTER (WHERE status='OVERDUE') AS overdue_milestones,
                   COUNT(*) FILTER (WHERE status='SUBMITTED') AS evidence_pending_review,
                   COUNT(*) FILTER (WHERE status='VERIFIED') AS verified_milestones,
                   (SELECT COUNT(*) FROM public.compliance_flag WHERE status='OPEN') AS open_flags
            FROM public.compliance_milestone
            """);
    }

    public Map<String, Object> turnaround() {
        return jdbc.queryForMap("""
            SELECT COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (decided_at-submitted_at))/86400.0)::NUMERIC,2),0) AS average_days,
                   COUNT(*) FILTER (WHERE decided_at IS NOT NULL) AS completed_applications
            FROM public.application WHERE submitted_at IS NOT NULL
            """);
    }

    public List<Map<String,Object>> pipeline() {
        return jdbc.queryForList("""
            SELECT status, COUNT(*) AS application_count, COALESCE(SUM(requested_amount),0) AS requested_amount
            FROM public.application GROUP BY status ORDER BY status
            """);
    }

    public List<Map<String,Object>> demandVsBudget() {
        return jdbc.queryForList("""
            SELECT r.id AS region_id, r.name AS region_name,
                   COALESCE(d.demand_amount,0) AS demand_amount,
                   COALESCE(b.allocated_budget,0) AS allocated_budget,
                   COALESCE(b.allocated_budget,0)-COALESCE(d.demand_amount,0) AS remaining_budget
            FROM public.region r
            LEFT JOIN (SELECT region_id,SUM(requested_amount) demand_amount FROM public.application GROUP BY region_id) d ON d.region_id=r.id
            LEFT JOIN (SELECT region_id,SUM(allocated) allocated_budget FROM public.scheme_region_budget GROUP BY region_id) b ON b.region_id=r.id
            WHERE r.type='DISTRICT'
            ORDER BY r.name
            """);
    }
}
