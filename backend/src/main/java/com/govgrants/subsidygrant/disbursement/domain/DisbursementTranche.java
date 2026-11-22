package com.govgrants.subsidygrant.disbursement.domain;

import com.govgrants.subsidygrant.entity.Application;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="disbursement_tranche", schema="public")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DisbursementTranche {
    public enum Status { PENDING, RELEASED, PAID, CANCELLED }
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="application_id", nullable=false) private Application application;
    @Column(nullable=false) private int sequence;
    @Column(nullable=false, precision=15, scale=2) private BigDecimal amount;
    @Enumerated(EnumType.STRING) @Column(nullable=false) @Builder.Default private Status status=Status.PENDING;
    @Column(name="scheduled_at") private Instant scheduledAt;
    @Column(name="treasury_reference", length=100) private String treasuryReference;
    @Column(name="released_at") private Instant releasedAt;
    @Column(name="paid_at") private Instant paidAt;
    @Column(name="released_by") private UUID releasedBy;
    @Column(name="paid_by") private UUID paidBy;
    @Column(name="created_at", nullable=false, updatable=false) private Instant createdAt;
    @Column(name="updated_at", nullable=false) private Instant updatedAt;
    @PrePersist void onCreate(){Instant n=Instant.now(); if(createdAt==null)createdAt=n; updatedAt=n;}
    @PreUpdate void onUpdate(){updatedAt=Instant.now();}
}
