package com.govgrants.subsidygrant.beneficiary.service;

import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.storage.service.FileAccessRule;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
class BeneficiaryFileAccessRule implements FileAccessRule {
    private final BeneficiaryDocumentService documents;

    BeneficiaryFileAccessRule(BeneficiaryDocumentService documents) {
        this.documents = documents;
    }

    @Override
    public boolean canView(UUID fileId, ActorContext actor) {
        return documents.canViewFile(fileId, actor);
    }
}
