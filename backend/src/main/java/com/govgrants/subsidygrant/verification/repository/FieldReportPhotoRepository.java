package com.govgrants.subsidygrant.verification.repository;

import com.govgrants.subsidygrant.verification.domain.FieldReportPhoto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface FieldReportPhotoRepository extends JpaRepository<FieldReportPhoto, UUID> {
    List<FieldReportPhoto> findByFieldReportIdIn(Collection<UUID> reportIds);

    boolean existsByFileId(UUID fileId);

    List<FieldReportPhoto> findByFileId(UUID fileId);
}
