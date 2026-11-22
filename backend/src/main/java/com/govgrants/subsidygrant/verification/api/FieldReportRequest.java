package com.govgrants.subsidygrant.verification.api;

import com.govgrants.subsidygrant.eligibility.domain.FieldFinding;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/** JSON part of the multipart field-report request (REQ-VER-01). */
public record FieldReportRequest(
        @NotNull LocalDate visitDate,
        @NotNull FieldFinding finding,
        @NotNull @Size(min = 10, max = 2000) String remarks,
        @NotNull @DecimalMin("0.01") BigDecimal recommendedAmount) {}
