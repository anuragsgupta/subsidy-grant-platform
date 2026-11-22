package com.govgrants.subsidygrant.verification.service;

import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.storage.service.FileAccessRule;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
class FieldPhotoAccessRule implements FileAccessRule {
    private final VerificationService verification;

    FieldPhotoAccessRule(VerificationService verification) {
        this.verification = verification;
    }

    @Override
    public boolean canView(UUID fileId, ActorContext actor) {
        return verification.canViewPhoto(fileId, actor);
    }
}
