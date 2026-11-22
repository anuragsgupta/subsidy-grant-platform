package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.common.exception.ConflictException;
import org.junit.jupiter.api.Test;

import static com.govgrants.subsidygrant.enums.ApplicationStatus.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ApplicationTransitionPolicyTest {

    private final ApplicationTransitionPolicy policy = new ApplicationTransitionPolicy();

    @Test
    void allowsSpecTransitions() {
        assertThat(policy.require(SUBMITTED, FIELD_PENDING).id()).isEqualTo("T02");
        assertThat(policy.require(DISTRICT_REVIEW, SECOND_REVIEW).id()).isEqualTo("T06");
        assertThat(policy.require(FINANCE_REVIEW, APPROVED).id()).isEqualTo("T14");
        assertThat(policy.require(BUDGET_HOLD, APPROVED).id()).isEqualTo("T18");
        assertThat(policy.require(APPROVED, TERMINATED).id()).isEqualTo("T20");
    }

    @Test
    void rejectsUnlistedTransitionsWith409() {
        assertThatThrownBy(() -> policy.require(FIELD_PENDING, APPROVED))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("FIELD_PENDING").hasMessageContaining("APPROVED");
        assertThatThrownBy(() -> policy.require(FINANCE_REVIEW, FIELD_PENDING)).isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> policy.require(REJECTED, SUBMITTED)).isInstanceOf(ConflictException.class);
    }

    @Test
    void terminalStatusesHaveNoExits() {
        for (var s : new com.govgrants.subsidygrant.enums.ApplicationStatus[]{AUTO_REJECTED, REJECTED, CLOSED, TERMINATED}) {
            assertThat(policy.allowedTargets(s)).isEmpty();
        }
    }
}
