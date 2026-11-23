package com.govgrants.subsidygrant.compliance.api;

import com.govgrants.subsidygrant.compliance.domain.ComplianceFlag;

import java.time.Instant;
import java.util.UUID;

public record FlagResponse(UUID id, UUID applicationId, String referenceNo, String beneficiaryName, UUID milestoneId,
                           String milestoneName, ComplianceFlag.Type flagType, ComplianceFlag.Status status,
                           String reason, String actionRemark, Instant originalDueAt, Instant extendedDueAt,
                           Instant openedAt, Instant resolvedAt) {

    public static FlagResponse of(ComplianceFlag f) {
        var app = f.getApplication();
        return new FlagResponse(f.getId(), app.getId(), app.getReferenceNo(), app.getBeneficiary().getFullName(),
                f.getMilestone() == null ? null : f.getMilestone().getId(),
                f.getMilestone() == null ? null : f.getMilestone().getName(), f.getFlagType(), f.getStatus(),
                f.getReason(), f.getActionRemark(), f.getOriginalDueAt(), f.getExtendedDueAt(), f.getOpenedAt(),
                f.getResolvedAt());
    }
}
