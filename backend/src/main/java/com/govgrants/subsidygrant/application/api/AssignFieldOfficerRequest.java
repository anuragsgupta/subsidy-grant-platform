package com.govgrants.subsidygrant.application.api;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record AssignFieldOfficerRequest(@NotNull UUID fieldOfficerId) {}
