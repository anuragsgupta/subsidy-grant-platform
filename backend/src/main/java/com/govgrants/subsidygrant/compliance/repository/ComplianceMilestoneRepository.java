package com.govgrants.subsidygrant.compliance.repository;
import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;
import java.util.*;
public interface ComplianceMilestoneRepository extends JpaRepository<ComplianceMilestone,UUID>{
 List<ComplianceMilestone> findByApplicationIdOrderBySequenceAsc(UUID applicationId);
 List<ComplianceMilestone> findByStatusInAndDueAtBefore(List<ComplianceMilestone.Status> statuses, Instant now);
}
