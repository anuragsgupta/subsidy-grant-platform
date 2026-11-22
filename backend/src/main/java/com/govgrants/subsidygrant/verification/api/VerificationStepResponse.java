package com.govgrants.subsidygrant.verification.api;

import com.govgrants.subsidygrant.verification.domain.VerificationDecision;
import com.govgrants.subsidygrant.verification.domain.VerificationLevel;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record VerificationStepResponse(UUID id, VerificationLevel level, VerificationDecision decision,
                                       UUID officerId, String officerName, String comment, String publicRemark,
                                       BigDecimal approvedAmount, Instant createdAt) {}
