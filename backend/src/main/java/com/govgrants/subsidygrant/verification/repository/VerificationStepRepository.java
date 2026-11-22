package com.govgrants.subsidygrant.verification.repository;

import com.govgrants.subsidygrant.verification.domain.VerificationStep;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface VerificationStepRepository extends JpaRepository<VerificationStep, UUID> {
    List<VerificationStep> findByApplicationIdOrderByCreatedAtAsc(UUID applicationId);
}
