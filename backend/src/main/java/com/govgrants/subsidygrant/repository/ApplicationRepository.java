package com.govgrants.subsidygrant.repository;

import com.govgrants.subsidygrant.entity.Application;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;
import com.govgrants.subsidygrant.enums.ApplicationStatus;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, UUID> {

    Optional<Application> findByReferenceNo(String referenceNo);

    boolean existsByReferenceNo(String referenceNo);

    boolean existsBySchemeId(UUID schemeId);

    boolean existsByBeneficiaryId(UUID beneficiaryId);

    @Query("""
        select case when count(a) > 0 then true else false end
        from Application a
        where a.beneficiary.id = :beneficiaryId and a.scheme.id = :schemeId
          and a.status not in :terminalStatuses
        """)
    boolean existsActiveSubmission(UUID beneficiaryId, UUID schemeId,
                                   java.util.Set<ApplicationStatus> terminalStatuses);

    @Query("select a from Application a where a.status in :statuses and a.pendingSince < :cutoff")
    java.util.List<Application> findPendingBefore(java.util.Set<ApplicationStatus> statuses,
                                                   java.time.Instant cutoff);

    Page<Application> findByBeneficiaryId(UUID beneficiaryId, Pageable pageable);

    Page<Application> findBySchemeId(UUID schemeId, Pageable pageable);
}
