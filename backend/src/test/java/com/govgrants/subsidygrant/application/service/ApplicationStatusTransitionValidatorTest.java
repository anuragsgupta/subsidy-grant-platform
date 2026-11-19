package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.common.exception.BusinessRuleException;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ApplicationStatusTransitionValidatorTest {
    private final ApplicationStatusTransitionValidator validator = new ApplicationStatusTransitionValidator();

    @Test
    void allowsExpectedVerificationTransitions() {
        validator.validate(ApplicationStatus.SUBMITTED, ApplicationStatus.UNDER_REVIEW);
        validator.validate(ApplicationStatus.UNDER_REVIEW, ApplicationStatus.FIELD_VERIFIED);
        validator.validate(ApplicationStatus.FIELD_VERIFIED, ApplicationStatus.DISTRICT_APPROVED);
        validator.validate(ApplicationStatus.DISTRICT_APPROVED, ApplicationStatus.FINANCE_APPROVED);
    }

    @Test
    void rejectsTerminalAndBackwardTransitions() {
        assertThatThrownBy(() -> validator.validate(ApplicationStatus.COMPLETED, ApplicationStatus.UNDER_REVIEW))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("not allowed");
        assertThatThrownBy(() -> validator.validate(ApplicationStatus.SUBMITTED, ApplicationStatus.COMPLETED))
                .isInstanceOf(BusinessRuleException.class);
    }
}
