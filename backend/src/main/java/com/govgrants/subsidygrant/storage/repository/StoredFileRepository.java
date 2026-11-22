package com.govgrants.subsidygrant.storage.repository;

import com.govgrants.subsidygrant.storage.domain.StoredFile;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface StoredFileRepository extends JpaRepository<StoredFile, UUID> {}
