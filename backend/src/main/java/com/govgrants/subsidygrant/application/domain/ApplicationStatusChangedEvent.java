package com.govgrants.subsidygrant.application.domain;

import com.govgrants.subsidygrant.enums.ApplicationStatus;

import java.util.UUID;

/** Published on every status transition; handled after commit to send notifications. */
public record ApplicationStatusChangedEvent(UUID applicationId, String referenceNo, ApplicationStatus from,
                                            ApplicationStatus to, String publicRemark, UUID beneficiaryUserId,
                                            Long regionId, UUID fieldOfficerId) {}
