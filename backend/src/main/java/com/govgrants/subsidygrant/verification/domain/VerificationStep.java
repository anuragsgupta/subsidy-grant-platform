package com.govgrants.subsidygrant.verification.domain;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "verification_step", schema = "public")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class VerificationStep {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "application_id", nullable = false)
    private UUID applicationId;

    @Enumerated(EnumType.STRING)
    @Column(name = "level", nullable = false, length = 20)
    private VerificationLevel level;

    @Enumerated(EnumType.STRING)
    @Column(name = "decision", nullable = false, length = 10)
    private VerificationDecision decision;

    @Column(name = "officer_id", nullable = false)
    private UUID officerId;

    @Column(name = "comment")
    private String comment;

    @Column(name = "public_remark")
    private String publicRemark;

    @Column(name = "approved_amount", precision = 14, scale = 2)
    private BigDecimal approvedAmount;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
