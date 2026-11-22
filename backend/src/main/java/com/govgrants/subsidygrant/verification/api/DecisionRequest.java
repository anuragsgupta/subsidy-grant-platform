package com.govgrants.subsidygrant.verification.api;

import com.govgrants.subsidygrant.verification.domain.VerificationDecision;
import com.govgrants.subsidygrant.verification.domain.VerificationLevel;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * REQ-VER-02. {@code level} is optional: when given it must match the level the application is waiting for.
 * comment is mandatory for REJECT/RETURN, publicRemark for REJECT; approvedAmount only at DISTRICT.
 */
public record DecisionRequest(
        VerificationLevel level,
        @NotNull VerificationDecision decision,
        @Size(max = 2000) String comment,
        @Size(max = 500) String publicRemark,
        BigDecimal approvedAmount) {}
