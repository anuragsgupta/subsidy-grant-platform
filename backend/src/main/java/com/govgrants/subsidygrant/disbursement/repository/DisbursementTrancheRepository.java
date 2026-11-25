package com.govgrants.subsidygrant.disbursement.repository;

import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DisbursementTrancheRepository extends JpaRepository<DisbursementTranche, UUID> {
    List<DisbursementTranche> findByApplicationIdOrderBySequenceAsc(UUID applicationId);

    Optional<DisbursementTranche> findByApplicationIdAndSequence(UUID applicationId, int sequence);

    boolean existsByApplicationId(UUID applicationId);

    /** A scheme's milestone plan is locked once any of its applications has tranches. */
    boolean existsByApplication_Scheme_Id(UUID schemeId);

    @Query("""
            select t from DisbursementTranche t
            where t.status in :statuses and (:all = true or t.application.regionId in :regions)
            order by t.scheduledAt""")
    List<DisbursementTranche> findScoped(Collection<DisbursementTranche.Status> statuses, boolean all, Collection<Long> regions);
}
