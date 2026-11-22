package com.govgrants.subsidygrant.storage.service;

import com.govgrants.subsidygrant.common.domain.ActorContext;

import java.util.UUID;

/**
 * A module that owns files (documents, field photos, milestone evidence) contributes a rule saying
 * who may download them. A download is allowed when any rule grants it.
 */
public interface FileAccessRule {
    boolean canView(UUID fileId, ActorContext actor);
}
