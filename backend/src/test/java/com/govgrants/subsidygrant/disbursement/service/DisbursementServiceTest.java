package com.govgrants.subsidygrant.disbursement.service;

import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;

class DisbursementServiceTest {
    @Test
    void trancheAmountsAlwaysAddExactlyToApprovedAmount() {
        var result=DisbursementService.calculateTrancheAmounts(new BigDecimal("100000.00"),
                List.of(new BigDecimal("30"),new BigDecimal("30"),new BigDecimal("40")));
        assertThat(result).containsExactly(new BigDecimal("30000.00"),new BigDecimal("30000.00"),new BigDecimal("40000.00"));
        assertThat(result.stream().reduce(BigDecimal.ZERO,BigDecimal::add)).isEqualByComparingTo("100000.00");
    }

    @Test
    void oddCentsGoToFinalTranche() {
        var result=DisbursementService.calculateTrancheAmounts(new BigDecimal("100.01"),
                List.of(new BigDecimal("50"),new BigDecimal("50")));
        assertThat(result).containsExactly(new BigDecimal("50.01"),new BigDecimal("50.00"));
        assertThat(result.stream().reduce(BigDecimal.ZERO,BigDecimal::add)).isEqualByComparingTo("100.01");
    }
}
