package com.govgrants.subsidygrant.beneficiary.api;

import com.govgrants.subsidygrant.beneficiary.domain.DocumentType;

import java.time.Instant;
import java.util.UUID;

public record DocumentResponse(UUID id, UUID fileId, DocumentType documentType, String originalFilename,
                               String contentType, long sizeBytes, String storageProvider, Instant uploadedAt) {}
