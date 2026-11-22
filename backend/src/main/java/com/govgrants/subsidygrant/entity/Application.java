package com.govgrants.subsidygrant.entity;

import com.govgrants.subsidygrant.enums.ApplicationStatus;
import com.govgrants.subsidygrant.eligibility.domain.RiskTier;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "application", schema = "public")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Application {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "reference_no", nullable = false, unique = true, length = 40)
    private String referenceNo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "beneficiary_id", nullable = false)
    private Beneficiary beneficiary;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scheme_id", nullable = false)
    private Scheme scheme;

    @Column(name = "requested_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal requestedAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private ApplicationStatus status = ApplicationStatus.DRAFT;

    @Column(name = "eligibility_score")
    private Integer eligibilityScore;

    @Enumerated(EnumType.STRING)
    @Column(name = "risk_tier", length = 10)
    private RiskTier riskTier;

    @Column(name = "region_id")
    private Long regionId;

    @Column(name = "approved_amount", precision = 14, scale = 2)
    private BigDecimal approvedAmount;

    @Column(name = "assigned_field_officer_id")
    private UUID assignedFieldOfficerId;

    @Column(name = "assigned_at")
    private Instant assignedAt;

    @Column(name = "last_public_remark")
    private String lastPublicRemark;

    @Enumerated(EnumType.STRING)
    @Column(name = "budget_hold_resume_status", length = 30)
    private ApplicationStatus budgetHoldResumeStatus;

    @Column(name = "decided_at")
    private Instant decidedAt;

    @Column(name = "pending_since")
    private Instant pendingSince;

    @Column(name = "escalated_at")
    private Instant escalatedAt;

    @Column(name = "escalation_count", nullable = false)
    private int escalationCount;

    @Column(name = "decision_comment")
    private String decisionComment;

    @Column(name = "acted_by")
    private UUID actedBy;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = now;
        }
        if (status == null) {
            status = ApplicationStatus.DRAFT;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }
}
