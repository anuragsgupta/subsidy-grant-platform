package com.govgrants.subsidygrant.compliance.service;

import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.storage.service.FileAccessRule;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
class ComplianceFileAccessRule implements FileAccessRule {
    private final ComplianceService service;

    ComplianceFileAccessRule(ComplianceService service) {
        this.service = service;
    }

    @Override
    public boolean canView(UUID fileId, ActorContext actor) {
        return service.canViewEvidence(fileId, actor);
    }
}
