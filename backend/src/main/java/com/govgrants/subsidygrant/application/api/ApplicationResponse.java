package com.govgrants.subsidygrant.application.api;

import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Role-filtered application view (REQ-APP-05). Hidden fields are null and omitted from JSON. */
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ApplicationResponse {
    private UUID id;
    private String referenceNo;
    private UUID beneficiaryId;
    private String beneficiaryFullName;
    private UUID schemeId;
    private String schemeName;
    private String schemeCode;
    private Long regionId;
    private String regionCode;
    private BigDecimal requestedAmount;
    private BigDecimal approvedAmount;
    private ApplicationStatus status;
    private Integer eligibilityScore;
    private RiskTier riskTier;
    /** Review level the application is waiting on: FIELD, DISTRICT, SECOND_DISTRICT, FINANCE (or null). */
    private String currentLevel;
    private UUID assignedFieldOfficerId;
    private String assignedFieldOfficerName;
    private Instant pendingSince;
    private Instant escalatedAt;
    private int escalationCount;
    private String decisionComment;
    private String lastPublicRemark;
    private ApplicationStatus budgetHoldResumeStatus;
    private Instant submittedAt;
    private Instant decidedAt;
    private Instant createdAt;
    private Instant updatedAt;
    /** Actions the current user can perform now: SUBMIT, FIELD_REPORT, DECIDE, ASSIGN, RESUME, ESCALATE. */
    private List<String> availableActions;
}
