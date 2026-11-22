package com.govgrants.subsidygrant.disbursement.domain;

import com.govgrants.subsidygrant.entity.Application;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="payment_record", schema="public")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PaymentRecord {
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @OneToOne(fetch=FetchType.LAZY) @JoinColumn(name="tranche_id", nullable=false, unique=true) private DisbursementTranche tranche;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="application_id", nullable=false) private Application application;
    @Column(nullable=false, precision=15, scale=2) private BigDecimal amount;
    @Column(name="treasury_reference", nullable=false, length=100) private String treasuryReference;
    @Column(name="paid_at", nullable=false) private Instant paidAt;
    @Column(name="entered_by") private UUID enteredBy;
    @Column(name="created_at", nullable=false, updatable=false) private Instant createdAt;
    @PrePersist void onCreate(){if(paidAt==null)paidAt=Instant.now(); if(createdAt==null)createdAt=Instant.now();}
}
