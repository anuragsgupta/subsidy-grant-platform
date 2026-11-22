package com.govgrants.subsidygrant.compliance.repository;

import com.govgrants.subsidygrant.compliance.domain.ComplianceFlag;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface ComplianceFlagRepository extends JpaRepository<ComplianceFlag, UUID> {
    List<ComplianceFlag> findByStatus(ComplianceFlag.Status status);
    boolean existsByMilestoneIdAndFlagTypeAndOpenedAtBetween(
            UUID milestoneId, ComplianceFlag.Type type, Instant start, Instant end);
}
