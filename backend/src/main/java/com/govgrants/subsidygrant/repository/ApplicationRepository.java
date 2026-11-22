package com.govgrants.subsidygrant.repository;

import com.govgrants.subsidygrant.entity.Application;
import com.govgrants.subsidygrant.enums.ApplicationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, UUID>, JpaSpecificationExecutor<Application> {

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
    boolean existsActiveSubmission(UUID beneficiaryId, UUID schemeId, Set<ApplicationStatus> terminalStatuses);

    @Query("select a from Application a where a.status in :statuses and a.pendingSince < :cutoff")
    List<Application> findPendingBefore(Set<ApplicationStatus> statuses, Instant cutoff);

    Page<Application> findByBeneficiaryId(UUID beneficiaryId, Pageable pageable);

    Page<Application> findBySchemeId(UUID schemeId, Pageable pageable);

    /**
     * BR-ROUTE-1: active field officer bound to the region with the fewest FIELD_PENDING applications;
     * ties → oldest most-recent assignment (never assigned first) → lowest id.
     */
    @Query(value = """
        SELECT u.id FROM public.app_user u
        JOIN public.user_role ur ON ur.user_id = u.id
        JOIN public.role r ON r.id = ur.role_id AND r.name = 'FIELD_OFFICER'
        JOIN public.user_region ug ON ug.user_id = u.id
        WHERE ug.region_id = :regionId AND u.active = TRUE
        ORDER BY (SELECT COUNT(*) FROM public.application a
                  WHERE a.assigned_field_officer_id = u.id AND a.status = 'FIELD_PENDING'),
                 (SELECT MAX(a.assigned_at) FROM public.application a
                  WHERE a.assigned_field_officer_id = u.id) NULLS FIRST,
                 u.id::text
        LIMIT 1
        """, nativeQuery = true)
    Optional<UUID> pickFieldOfficer(Long regionId);

    @Query(value = """
        SELECT EXISTS (SELECT 1 FROM public.app_user u
          JOIN public.user_role ur ON ur.user_id = u.id
          JOIN public.role r ON r.id = ur.role_id AND r.name = 'FIELD_OFFICER'
          JOIN public.user_region ug ON ug.user_id = u.id
          WHERE u.id = :userId AND ug.region_id = :regionId AND u.active = TRUE)
        """, nativeQuery = true)
    boolean isActiveFieldOfficerInRegion(UUID userId, Long regionId);

    @Query(value = "SELECT full_name FROM public.app_user WHERE id = :userId", nativeQuery = true)
    Optional<String> findUserName(UUID userId);
}
