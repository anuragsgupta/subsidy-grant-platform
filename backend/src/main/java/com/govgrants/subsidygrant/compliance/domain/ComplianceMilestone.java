package com.govgrants.subsidygrant.compliance.domain;

import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;
import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.storage.domain.StoredFile;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="compliance_milestone", schema="public")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ComplianceMilestone {
    public enum Status { PENDING, SUBMITTED, VERIFIED, REJECTED, OVERDUE }
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="application_id", nullable=false) private Application application;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="tranche_id") private DisbursementTranche tranche;
    @Column(nullable=false) private int sequence;
    @Column(nullable=false, length=200) private String name;
    @Column(columnDefinition="TEXT") private String description;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="evidence_file_id") private StoredFile evidenceFile;
    @Column(name="due_at", nullable=false) private Instant dueAt;
    @Enumerated(EnumType.STRING) @Column(nullable=false) @Builder.Default private Status status=Status.PENDING;
    @Column(name="submitted_at") private Instant submittedAt;
    @Column(name="verified_at") private Instant verifiedAt;
    @Column(name="verified_by") private UUID verifiedBy;
    @Column(name="rejection_reason", columnDefinition="TEXT") private String rejectionReason;
    @Column(name="created_at", nullable=false, updatable=false) private Instant createdAt;
    @Column(name="updated_at", nullable=false) private Instant updatedAt;
    @PrePersist void onCreate(){Instant n=Instant.now();if(createdAt==null)createdAt=n;updatedAt=n;}
    @PreUpdate void onUpdate(){updatedAt=Instant.now();}
}
