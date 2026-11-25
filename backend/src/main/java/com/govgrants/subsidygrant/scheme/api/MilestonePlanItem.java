package com.govgrants.subsidygrant.scheme.api;

import com.govgrants.subsidygrant.scheme.domain.MilestoneTemplate;

import java.math.BigDecimal;

/**
 * One milestone of a scheme's disbursement plan: one tranche + one compliance milestone each.
 * dueDays counts from the previous milestone (the first from approval); requiredEvidence is stored in
 * milestone_template.description and copied to every generated compliance milestone.
 */
public record MilestonePlanItem(int sequence, String name, BigDecimal tranchePercentage, int dueDays,
                                String requiredEvidence) {

    public static MilestonePlanItem of(MilestoneTemplate t) {
        return new MilestonePlanItem(t.getSequence(), t.getName(), t.getTranchePercentage(), t.getDueDays(),
                t.getDescription());
    }
}
