package com.govgrants.subsidygrant.application.domain;

import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.entity.Application;

/**
 * Published synchronously inside the approval transaction (BR-BUD-6), so listeners such as the
 * disbursement module can generate tranches atomically with the approval.
 */
public record ApplicationApprovedEvent(Application application, ActorContext actor) {}
