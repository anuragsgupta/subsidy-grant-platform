package com.govgrants.subsidygrant.application.api;

import com.govgrants.subsidygrant.enums.ApplicationStatus;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ApplicationEscalationResponse {
    private UUID applicationId;
    private ApplicationStatus status;
    private int escalationCount;
    private Instant escalatedAt;
}
