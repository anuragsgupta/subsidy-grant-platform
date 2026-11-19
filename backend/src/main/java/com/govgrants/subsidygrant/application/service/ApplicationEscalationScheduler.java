package com.govgrants.subsidygrant.application.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ApplicationEscalationScheduler {
    private final ApplicationService applicationService;

    public ApplicationEscalationScheduler(ApplicationService applicationService) {
        this.applicationService = applicationService;
    }

    @Scheduled(fixedDelayString = "${workflow.escalation-scan-ms:3600000}")
    public void escalateOverdueApplications() {
        applicationService.escalateOverdueApplications();
    }
}
