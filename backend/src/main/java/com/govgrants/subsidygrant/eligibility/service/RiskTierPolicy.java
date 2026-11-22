package com.govgrants.subsidygrant.eligibility.service;

import com.govgrants.subsidygrant.eligibility.domain.FieldFinding;
import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import com.govgrants.subsidygrant.eligibility.domain.SettingsSnapshot;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/** BR-RISK: HIGH, then MEDIUM, then LOW (first match wins). */
@Component
public class RiskTierPolicy {

    public RiskTier determine(int score, BigDecimal amount, SettingsSnapshot settings) {
        return determine(score, amount, null, settings);
    }

    public RiskTier determine(int score, BigDecimal amount, FieldFinding finding, SettingsSnapshot settings) {
        if (score < settings.mediumMinScore() || amount.compareTo(settings.mediumMaxAmount()) > 0
                || finding == FieldFinding.MAJOR_MISMATCH) {
            return RiskTier.HIGH;
        }
        if (score < settings.lowMinScore() || amount.compareTo(settings.lowMaxAmount()) > 0) {
            return RiskTier.MEDIUM;
        }
        return RiskTier.LOW;
    }

    /** BR-RISK-2: a recomputed tier may only stay the same or escalate. */
    public RiskTier escalateOnly(RiskTier current, RiskTier recomputed) {
        if (current == null) return recomputed;
        return recomputed.ordinal() > current.ordinal() ? recomputed : current;
    }
}
