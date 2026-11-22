package com.govgrants.subsidygrant.verification.domain;

import com.govgrants.subsidygrant.enums.ApplicationStatus;

/** Review levels (BR-SOD-1). FIELD is recorded as field_report rows, the rest as verification_step rows. */
public enum VerificationLevel {
    FIELD, DISTRICT, SECOND_DISTRICT, FINANCE;

    /** The level whose decision an application in this status is waiting for, or null. */
    public static VerificationLevel forStatus(ApplicationStatus status) {
        return switch (status) {
            case FIELD_PENDING -> FIELD;
            case DISTRICT_REVIEW -> DISTRICT;
            case SECOND_REVIEW -> SECOND_DISTRICT;
            case FINANCE_REVIEW -> FINANCE;
            default -> null;
        };
    }
}
