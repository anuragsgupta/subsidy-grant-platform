package com.govgrants.subsidygrant.application.service;

import com.govgrants.subsidygrant.application.domain.ApplicationStatusChangedEvent;
import com.govgrants.subsidygrant.notification.service.NotificationService;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import static com.govgrants.subsidygrant.application.service.ApplicationAccessService.*;

/** Turns status changes into in-app notifications after the business transaction commits (REQ-NTF-01). */
@Component
public class ApplicationNotificationListener {

    private final NotificationService notifications;

    public ApplicationNotificationListener(NotificationService notifications) {
        this.notifications = notifications;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onStatusChanged(ApplicationStatusChangedEvent e) {
        String ref = e.referenceNo();
        String link = "/applications/" + e.applicationId();
        String remark = e.publicRemark() == null || e.publicRemark().isBlank() ? "" : " — " + e.publicRemark();
        notifications.notifyUser(e.beneficiaryUserId(), "APPLICATION_STATUS", "Application " + ref + " updated",
                "Status changed to " + label(e.to()) + remark, "/portal/applications/" + e.applicationId());
        switch (e.to()) {
            case FIELD_PENDING -> notifications.notifyUser(e.fieldOfficerId(), "FIELD_ASSIGNMENT",
                    "Field verification assigned", "Application " + ref + " needs a site visit", "/field" + link);
            case DISTRICT_REVIEW -> notifications.notifyRole(DISTRICT_OFFICER, e.regionId(), "REVIEW_PENDING",
                    "District review pending", "Field report filed for " + ref, "/district" + link);
            case SECOND_REVIEW -> notifications.notifyRole(DISTRICT_OFFICER, e.regionId(), "REVIEW_PENDING",
                    "Second review required", "High-risk application " + ref + " needs a second district review",
                    "/district" + link);
            case FINANCE_REVIEW -> notifications.notifyRole(FINANCE_APPROVER, null, "REVIEW_PENDING",
                    "Finance approval pending", "Application " + ref + " is awaiting finance approval", "/finance" + link);
            case BUDGET_HOLD -> notifications.notifyRole(ADMIN, null, "BUDGET_HOLD",
                    "Application on budget hold", ref + " is on hold: insufficient budget", "/admin" + link);
            default -> { }
        }
    }

    private static String label(Enum<?> status) {
        String s = status.name().replace('_', ' ').toLowerCase();
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
