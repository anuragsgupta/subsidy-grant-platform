package com.govgrants.subsidygrant.application.api;

import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import lombok.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ApplicationResponse {
    private UUID id;
    private String referenceNo;
    private UUID beneficiaryId;
    private String beneficiaryFullName;
    private UUID schemeId;
    private String schemeName;
    private String schemeCode;
    private BigDecimal requestedAmount;
    private ApplicationStatus status;
    private Integer eligibilityScore;
    private RiskTier riskTier;
    private String verificationLevel;
    private Instant pendingSince;
    private Instant escalatedAt;
    private int escalationCount;
    private String decisionComment;
    private Instant submittedAt;
    private Instant createdAt;
    private Instant updatedAt;
}
