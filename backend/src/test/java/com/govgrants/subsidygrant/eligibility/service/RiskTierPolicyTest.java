package com.govgrants.subsidygrant.eligibility.service;

import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import com.govgrants.subsidygrant.eligibility.domain.SettingsSnapshot;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class RiskTierPolicyTest {
    private final RiskTierPolicy policy = new RiskTierPolicy();
    private final SettingsSnapshot settings = new SettingsSnapshot(75, new BigDecimal("50000.00"),
            50, new BigDecimal("200000.00"));

    @Test
    void usesInclusiveScoreAndAmountBoundaries() {
        assertThat(policy.determine(75, new BigDecimal("50000.00"), settings)).isEqualTo(RiskTier.LOW);
        assertThat(policy.determine(74, new BigDecimal("50000.00"), settings)).isEqualTo(RiskTier.MEDIUM);
        assertThat(policy.determine(50, new BigDecimal("200000.00"), settings)).isEqualTo(RiskTier.MEDIUM);
        assertThat(policy.determine(50, new BigDecimal("200000.01"), settings)).isEqualTo(RiskTier.HIGH);
    }
}
