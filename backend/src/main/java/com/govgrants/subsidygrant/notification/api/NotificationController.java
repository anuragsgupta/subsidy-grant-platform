package com.govgrants.subsidygrant.notification.api;

import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.response.ApiResponse;
import com.govgrants.subsidygrant.common.response.PagedResponse;
import com.govgrants.subsidygrant.notification.domain.Notification;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
@Tag(name = "Notifications", description = "In-app notifications and reminders")
public class NotificationController {

    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    @GetMapping
    public ApiResponse<PagedResponse<Notification>> list(@RequestParam(defaultValue = "0") int page,
                                                         @RequestParam(defaultValue = "20") int size,
                                                         HttpServletRequest request) {
        ActorContext actor = CurrentActor.require(request);
        return ApiResponse.success("Notifications retrieved",
                PagedResponse.from(service.list(actor, PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size))))));
    }

    @GetMapping("/unread-count")
    public ApiResponse<Map<String, Long>> unread(HttpServletRequest request) {
        return ApiResponse.success("Unread count", Map.of("count", service.unreadCount(CurrentActor.require(request))));
    }

    @PostMapping("/{id}/read")
    public ApiResponse<Void> markRead(@PathVariable UUID id, HttpServletRequest request) {
        service.markRead(id, CurrentActor.require(request));
        return ApiResponse.success("Notification marked as read", null);
    }

    @PostMapping("/read-all")
    public ApiResponse<Map<String, Integer>> markAll(HttpServletRequest request) {
        return ApiResponse.success("Notifications marked as read",
                Map.of("updated", service.markAllRead(CurrentActor.require(request))));
    }
}
