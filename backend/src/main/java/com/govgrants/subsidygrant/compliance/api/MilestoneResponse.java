package com.govgrants.subsidygrant.compliance.api;

import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;

import java.time.Instant;
import java.util.UUID;

public record MilestoneResponse(UUID id, UUID applicationId, String referenceNo, String beneficiaryName,
                                String schemeName, UUID trancheId, int sequence, String name, String description,
                                Instant dueAt, ComplianceMilestone.Status status, Instant submittedAt,
                                Instant verifiedAt, String rejectionReason, UUID evidenceFileId) {

    public static MilestoneResponse of(ComplianceMilestone m) {
        var app = m.getApplication();
        return new MilestoneResponse(m.getId(), app.getId(), app.getReferenceNo(), app.getBeneficiary().getFullName(),
                app.getScheme().getName(), m.getTranche() == null ? null : m.getTranche().getId(), m.getSequence(),
                m.getName(), m.getDescription(), m.getDueAt(), m.getStatus(), m.getSubmittedAt(), m.getVerifiedAt(),
                m.getRejectionReason(), m.getEvidenceFile() == null ? null : m.getEvidenceFile().getId());
    }
}
