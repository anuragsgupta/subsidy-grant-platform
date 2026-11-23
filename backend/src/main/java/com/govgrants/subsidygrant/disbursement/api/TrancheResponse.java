package com.govgrants.subsidygrant.disbursement.api;

import com.govgrants.subsidygrant.compliance.domain.ComplianceMilestone;
import com.govgrants.subsidygrant.disbursement.domain.DisbursementTranche;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Tranche plus its milestone; {@code releasable}/{@code blockedReason} tell the finance UI what to enable. */
public record TrancheResponse(UUID id, UUID applicationId, String referenceNo, String beneficiaryName,
                              String schemeName, Long regionId, int sequence, BigDecimal amount,
                              DisbursementTranche.Status status, Instant dueAt, String treasuryReference,
                              Instant releasedAt, Instant paidAt, UUID milestoneId, String milestoneName,
                              ComplianceMilestone.Status milestoneStatus, boolean releasable, String blockedReason) {}
