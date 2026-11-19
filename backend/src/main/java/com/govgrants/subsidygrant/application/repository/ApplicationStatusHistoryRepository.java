package com.govgrants.subsidygrant.application.repository;

import com.govgrants.subsidygrant.application.domain.ApplicationStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ApplicationStatusHistoryRepository extends JpaRepository<ApplicationStatusHistory, UUID> {
    List<ApplicationStatusHistory> findByApplicationIdOrderByOccurredAtAsc(UUID applicationId);
}
