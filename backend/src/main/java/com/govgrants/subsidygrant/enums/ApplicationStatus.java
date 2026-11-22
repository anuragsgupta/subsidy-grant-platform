package com.govgrants.subsidygrant.enums;

import java.util.EnumSet;
import java.util.Set;

/** Application lifecycle, requirements §6.1 (DRAFT kept for unsaved beneficiary drafts). */
public enum ApplicationStatus {
    DRAFT,
    SUBMITTED,
    AUTO_REJECTED,
    FIELD_PENDING,
    DISTRICT_REVIEW,
    SECOND_REVIEW,
    FINANCE_REVIEW,
    BUDGET_HOLD,
    APPROVED,
    REJECTED,
    CLOSED,
    TERMINATED;

    public static final Set<ApplicationStatus> TERMINAL =
            EnumSet.of(AUTO_REJECTED, REJECTED, CLOSED, TERMINATED);

    /** Statuses in which the application is waiting on a reviewer. */
    public static final Set<ApplicationStatus> IN_REVIEW =
            EnumSet.of(SUBMITTED, FIELD_PENDING, DISTRICT_REVIEW, SECOND_REVIEW, FINANCE_REVIEW, BUDGET_HOLD);

    public boolean isTerminal() {
        return TERMINAL.contains(this);
    }
}
