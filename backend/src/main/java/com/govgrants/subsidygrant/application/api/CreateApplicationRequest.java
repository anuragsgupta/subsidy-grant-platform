package com.govgrants.subsidygrant.application.api;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.math.BigDecimal;
import java.util.UUID;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class CreateApplicationRequest {
    /** Optional for beneficiaries (resolved from the logged-in user); required for admins. */
    private UUID beneficiaryId;

    @NotNull(message = "Scheme ID is required")
    private UUID schemeId;

    /** Optional; generated when blank. */
    @Size(max = 40)
    private String referenceNo;

    @NotNull(message = "Requested amount is required")
    @DecimalMin(value = "0.01", message = "Requested amount must be greater than zero")
    private BigDecimal requestedAmount;

    /** true (default) submits immediately; false saves a DRAFT. */
    private Boolean submit;
}
