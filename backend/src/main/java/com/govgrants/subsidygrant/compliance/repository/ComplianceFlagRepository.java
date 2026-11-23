package com.govgrants.subsidygrant.compliance.repository;

import com.govgrants.subsidygrant.compliance.domain.ComplianceFlag;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.UUID;

public interface ComplianceFlagRepository extends JpaRepository<ComplianceFlag, UUID> {
    boolean existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(UUID milestoneId, ComplianceFlag.Type type, Instant start, Instant end);

    /** A SUSPENDED flag blocks tranche release until a district officer extends it (BR-CMP-3). */
    boolean existsByApplicationIdAndStatus(UUID applicationId, ComplianceFlag.Status status);

    @Query("""
            select f from ComplianceFlag f
            where f.status in :statuses and (:all = true or f.application.regionId in :regions)
            order by f.openedAt desc""")
    Page<ComplianceFlag> findScoped(Collection<ComplianceFlag.Status> statuses, boolean all, Collection<Long> regions, Pageable pageable);
}
