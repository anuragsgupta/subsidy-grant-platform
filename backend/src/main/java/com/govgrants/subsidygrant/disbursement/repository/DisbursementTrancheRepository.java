package com.govgrants.subsidygrant.disbursement.repository;
import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface DisbursementTrancheRepository extends JpaRepository<DisbursementTranche,UUID>{
 List<DisbursementTranche> findByApplicationIdOrderBySequenceAsc(UUID applicationId);
 boolean existsByApplicationId(UUID applicationId);
}
