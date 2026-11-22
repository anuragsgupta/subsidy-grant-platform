package com.govgrants.subsidygrant.verification.api;

import com.govgrants.subsidygrant.eligibility.domain.FieldFinding;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record FieldReportResponse(UUID id, int reportNo, UUID fieldOfficerId, String fieldOfficerName,
                                  LocalDate visitDate, FieldFinding finding, String remarks,
                                  BigDecimal recommendedAmount, List<UUID> photoFileIds, Instant createdAt) {}
