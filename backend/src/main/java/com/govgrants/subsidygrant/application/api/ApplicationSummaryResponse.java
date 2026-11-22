package com.govgrants.subsidygrant.application.api;

import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ApplicationSummaryResponse {
    private UUID id;
    private String referenceNo;
    private UUID beneficiaryId;
    private String beneficiaryFullName;
    private UUID schemeId;
    private String schemeCode;
    private String schemeName;
    private String regionCode;
    private BigDecimal requestedAmount;
    private BigDecimal approvedAmount;
    private ApplicationStatus status;
    private RiskTier riskTier;
    private String currentLevel;
    private UUID assignedFieldOfficerId;
    private Instant pendingSince;
    private Instant escalatedAt;
    private Instant submittedAt;
    private Instant createdAt;
}
