package com.govgrants.subsidygrant.beneficiary.service;

import com.govgrants.subsidygrant.beneficiary.api.DocumentResponse;
import com.govgrants.subsidygrant.beneficiary.domain.BeneficiaryDocument;
import com.govgrants.subsidygrant.beneficiary.domain.DocumentType;
import com.govgrants.subsidygrant.beneficiary.repository.BeneficiaryDocumentRepository;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.storage.domain.StoredFile;
import com.govgrants.subsidygrant.storage.repository.StoredFileRepository;
import com.govgrants.subsidygrant.storage.service.StorageService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

/** REQ-DOC-01: beneficiary document upload and listing. */
@Service
@Transactional
public class BeneficiaryDocumentService {

    private final BeneficiaryDocumentRepository documents;
    private final StoredFileRepository files;
    private final StorageService storage;
    private final BeneficiaryAccessService access;

    public BeneficiaryDocumentService(BeneficiaryDocumentRepository documents, StoredFileRepository files,
                                      StorageService storage, BeneficiaryAccessService access) {
        this.documents = documents;
        this.files = files;
        this.storage = storage;
        this.access = access;
    }

    public DocumentResponse upload(UUID beneficiaryId, DocumentType type, MultipartFile file, ActorContext actor) {
        access.requireEdit(beneficiaryId, actor);
        StoredFile stored = storage.store(file, StorageService.DOCUMENTS, "beneficiaries/" + beneficiaryId, actor.userId());
        BeneficiaryDocument doc = documents.save(BeneficiaryDocument.builder().beneficiaryId(beneficiaryId)
                .fileId(stored.getId()).documentType(type == null ? DocumentType.OTHER : type).build());
        return toResponse(doc, stored);
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> list(UUID beneficiaryId, ActorContext actor) {
        access.requireView(beneficiaryId, actor);
        return documents.findByBeneficiaryIdOrderByCreatedAtDesc(beneficiaryId).stream()
                .map(d -> toResponse(d, files.findById(d.getFileId()).orElse(null))).toList();
    }

    /** Whether the actor may download a file that belongs to a beneficiary document. */
    @Transactional(readOnly = true)
    public boolean canViewFile(UUID fileId, ActorContext actor) {
        return documents.findByFileId(fileId).map(d -> {
            try {
                access.requireView(d.getBeneficiaryId(), actor);
                return true;
            } catch (RuntimeException e) {
                return false;
            }
        }).orElse(false);
    }

    private static DocumentResponse toResponse(BeneficiaryDocument d, StoredFile f) {
        return new DocumentResponse(d.getId(), d.getFileId(), d.getDocumentType(),
                f == null ? null : f.getOriginalFilename(), f == null ? null : f.getContentType(),
                f == null ? 0 : f.getSizeBytes(), f == null ? null : f.getStorageProvider().name(), d.getCreatedAt());
    }
}
