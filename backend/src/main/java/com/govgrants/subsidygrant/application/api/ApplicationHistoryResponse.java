package com.govgrants.subsidygrant.application.api;

import com.govgrants.subsidygrant.enums.ApplicationStatus;

import java.time.Instant;
import java.util.UUID;

/** History row; actor and internal comment are null for beneficiaries (AC-APP-04.1). */
public record ApplicationHistoryResponse(UUID id, ApplicationStatus fromStatus, ApplicationStatus toStatus,
                                         String action, UUID actorId, String actorName, String actorRole,
                                         String comment, String publicRemark, Instant occurredAt) {}
