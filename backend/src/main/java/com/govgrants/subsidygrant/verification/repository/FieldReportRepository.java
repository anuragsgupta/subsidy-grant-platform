package com.govgrants.subsidygrant.verification.repository;

import com.govgrants.subsidygrant.verification.domain.FieldReport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FieldReportRepository extends JpaRepository<FieldReport, UUID> {
    List<FieldReport> findByApplicationIdOrderByReportNoAsc(UUID applicationId);

    Optional<FieldReport> findFirstByApplicationIdOrderByReportNoDesc(UUID applicationId);

    boolean existsByApplicationIdAndFieldOfficerId(UUID applicationId, UUID fieldOfficerId);
}
