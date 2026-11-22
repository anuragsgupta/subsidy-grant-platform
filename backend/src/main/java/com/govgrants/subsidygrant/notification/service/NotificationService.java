package com.govgrants.subsidygrant.notification.service;

import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.AccessDeniedException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.notification.domain.Notification;
import com.govgrants.subsidygrant.notification.repository.NotificationRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * In-app notification delivery (REQ-NTF-01). Writes run in their own transaction and swallow
 * failures so that a notification problem never rolls back the business transaction.
 */
@Slf4j
@Service
public class NotificationService {

    private final NotificationRepository repository;

    public NotificationService(NotificationRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUser(UUID userId, String type, String title, String message, String link) {
        if (userId == null) return;
        save(Notification.builder().userId(userId).type(type).title(title).message(message).link(link).build());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyRole(String role, Long regionId, String type, String title, String message, String link) {
        save(Notification.builder().targetRole(role).regionId(regionId).type(type)
                .title(title).message(message).link(link).build());
    }

    /** Idempotent variant for scheduled reminders: a dedupeKey is only ever delivered once. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUserOnce(String dedupeKey, UUID userId, String type, String title, String message, String link) {
        if (userId == null || repository.existsByDedupeKey(dedupeKey)) return;
        save(Notification.builder().userId(userId).dedupeKey(dedupeKey).type(type)
                .title(title).message(message).link(link).build());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyRoleOnce(String dedupeKey, String role, Long regionId, String type, String title,
                               String message, String link) {
        if (repository.existsByDedupeKey(dedupeKey)) return;
        save(Notification.builder().targetRole(role).regionId(regionId).dedupeKey(dedupeKey).type(type)
                .title(title).message(message).link(link).build());
    }

    private void save(Notification notification) {
        try {
            repository.save(notification);
        } catch (RuntimeException ex) {
            log.warn("Notification delivery failed ({}): {}", notification.getType(), ex.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public Page<Notification> list(ActorContext actor, Pageable pageable) {
        return repository.findVisible(actor.userId(), actor.role(), regions(actor), pageable);
    }

    @Transactional(readOnly = true)
    public long unreadCount(ActorContext actor) {
        return repository.countUnread(actor.userId(), actor.role(), regions(actor));
    }

    @Transactional
    public void markRead(UUID id, ActorContext actor) {
        Notification n = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found: " + id));
        boolean mine = actor.userId().equals(n.getUserId())
                || (n.getUserId() == null && actor.hasRole(n.getTargetRole()));
        if (!mine) throw new AccessDeniedException("Not your notification");
        if (n.getReadAt() == null) n.setReadAt(Instant.now());
    }

    @Transactional
    public int markAllRead(ActorContext actor) {
        List<Notification> unread = repository.findVisible(actor.userId(), actor.role(), regions(actor),
                Pageable.ofSize(500)).stream().filter(n -> n.getReadAt() == null).toList();
        Instant now = Instant.now();
        unread.forEach(n -> n.setReadAt(now));
        return unread.size();
    }

    private static List<Long> regions(ActorContext actor) {
        // JPQL "in" needs a non-empty collection.
        return actor.regionIds() == null || actor.regionIds().isEmpty() ? List.of(-1L) : actor.regionIds();
    }
}
