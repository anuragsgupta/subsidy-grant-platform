package com.govgrants.subsidygrant.compliance.repository;

import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ComplianceMilestoneRepository extends JpaRepository<ComplianceMilestone, UUID> {
    List<ComplianceMilestone> findByApplicationIdOrderBySequenceAsc(UUID applicationId);

    List<ComplianceMilestone> findByStatusInAndDueAtBefore(Collection<ComplianceMilestone.Status> statuses, Instant cutoff);

    /** Reminder window: still open and due between now and the horizon. */
    List<ComplianceMilestone> findByStatusInAndDueAtBetween(Collection<ComplianceMilestone.Status> statuses, Instant from, Instant to);

    Optional<ComplianceMilestone> findByTrancheId(UUID trancheId);

    Optional<ComplianceMilestone> findByEvidenceFileId(UUID fileId);

    /** Officer / admin work list; regions is never empty (callers pass -1 for "none"). */
    @Query("""
            select m from ComplianceMilestone m
            where m.status in :statuses and (:all = true or m.application.regionId in :regions)
            order by m.dueAt""")
    List<ComplianceMilestone> findScoped(Collection<ComplianceMilestone.Status> statuses, boolean all, Collection<Long> regions);

    @Query("""
            select m from ComplianceMilestone m
            where m.status in :statuses and m.application.beneficiary.user.id = :userId
            order by m.dueAt""")
    List<ComplianceMilestone> findOwned(Collection<ComplianceMilestone.Status> statuses, UUID userId);
}
