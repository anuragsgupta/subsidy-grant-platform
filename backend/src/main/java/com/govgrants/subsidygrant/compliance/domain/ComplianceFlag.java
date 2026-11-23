package com.govgrants.subsidygrant.compliance.domain;

import com.govgrants.subsidygrant.entity.Application;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="compliance_flag", schema="public")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ComplianceFlag {
    public enum Type { OVERDUE, EXTENDED, SUSPENDED, TERMINATED }
    public enum Status { OPEN, RESOLVED, SUSPENDED, TERMINATED }
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="application_id", nullable=false) private Application application;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="milestone_id") private ComplianceMilestone milestone;
    @Enumerated(EnumType.STRING) @Column(name="flag_type", nullable=false) private Type flagType;
    @Enumerated(EnumType.STRING) @Column(nullable=false) private Status status;
    @Column(nullable=false,columnDefinition="TEXT") private String reason;
    @Column(name="original_due_at") private Instant originalDueAt;
    @Column(name="extended_due_at") private Instant extendedDueAt;
    @Column(name="opened_at",nullable=false) private Instant openedAt;
    @Column(name="resolved_at") private Instant resolvedAt;
    @Column(name="action_by") private UUID actionBy;
    @Column(name="action_remark",columnDefinition="TEXT") private String actionRemark;
    @Column(name="created_at",nullable=false,updatable=false) private Instant createdAt;
    @Column(name="updated_at",nullable=false) private Instant updatedAt;
    @PrePersist void onCreate(){Instant n=Instant.now();if(openedAt==null)openedAt=n;if(createdAt==null)createdAt=n;updatedAt=n;}
    @PreUpdate void onUpdate(){updatedAt=Instant.now();}
}
