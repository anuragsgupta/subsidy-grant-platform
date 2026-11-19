package com.govgrants.subsidygrant.eligibility.service;

import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import com.govgrants.subsidygrant.eligibility.domain.SettingsSnapshot;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class RiskTierPolicy {
    public RiskTier determine(int score, BigDecimal amount, SettingsSnapshot settings) {
        if (score >= settings.lowMinScore() && amount.compareTo(settings.lowMaxAmount()) <= 0) {
            return RiskTier.LOW;
        }
        if (score >= settings.mediumMinScore() && amount.compareTo(settings.mediumMaxAmount()) <= 0) {
            return RiskTier.MEDIUM;
        }
        return RiskTier.HIGH;
    }
}
