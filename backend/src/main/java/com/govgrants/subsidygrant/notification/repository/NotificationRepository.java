package com.govgrants.subsidygrant.notification.repository;

import com.govgrants.subsidygrant.notification.domain.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    String VISIBLE = """
            (n.userId = :userId
             or (n.userId is null and n.targetRole = :role
                 and (n.regionId is null or n.regionId in :regionIds)))
            """;

    @Query("select n from Notification n where " + VISIBLE + " order by n.createdAt desc")
    Page<Notification> findVisible(UUID userId, String role, Collection<Long> regionIds, Pageable pageable);

    @Query("select count(n) from Notification n where n.readAt is null and " + VISIBLE)
    long countUnread(UUID userId, String role, Collection<Long> regionIds);

    boolean existsByDedupeKey(String dedupeKey);
}
