package com.govgrants.subsidygrant.disbursement.repository;
import com.govgrants.subsidygrant.disbursement.domain.PaymentRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface PaymentRecordRepository extends JpaRepository<PaymentRecord,UUID>{ Optional<PaymentRecord> findByTrancheId(UUID trancheId); }
