package com.govgrants.subsidygrant.application.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor
public class ApplicationDecisionRequest {
    @NotNull
    private DecisionAction action;
    @NotBlank
    private String comment;

    public enum DecisionAction {
        APPROVE, REJECT, CLARIFICATION, ESCALATE
    }
}
