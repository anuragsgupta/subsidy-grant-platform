package com.govgrants.subsidygrant.verification.domain;

import com.govgrants.subsidygrant.eligibility.domain.FieldFinding;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "field_report", schema = "public")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class FieldReport {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "application_id", nullable = false)
    private UUID applicationId;

    @Column(name = "report_no", nullable = false)
    private int reportNo;

    @Column(name = "field_officer_id", nullable = false)
    private UUID fieldOfficerId;

    @Column(name = "visit_date", nullable = false)
    private LocalDate visitDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "finding", nullable = false, length = 20)
    private FieldFinding finding;

    @Column(name = "remarks", nullable = false)
    private String remarks;

    @Column(name = "recommended_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal recommendedAmount;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
