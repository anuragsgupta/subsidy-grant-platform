package com.govgrants.subsidygrant.beneficiary.repository;

import com.govgrants.subsidygrant.beneficiary.domain.BeneficiaryDocument;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BeneficiaryDocumentRepository extends JpaRepository<BeneficiaryDocument, UUID> {
    List<BeneficiaryDocument> findByBeneficiaryIdOrderByCreatedAtDesc(UUID beneficiaryId);

    Optional<BeneficiaryDocument> findByFileId(UUID fileId);
}
