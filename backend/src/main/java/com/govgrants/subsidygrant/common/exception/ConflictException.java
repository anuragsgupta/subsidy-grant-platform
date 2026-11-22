package com.govgrants.subsidygrant.common.exception;

import org.springframework.http.HttpStatus;

/** 409 — the request conflicts with the current state (e.g. INVALID_STATUS_TRANSITION). */
public class ConflictException extends BusinessException {

    public ConflictException(String errorCode, String message) {
        super(HttpStatus.CONFLICT, errorCode, message);
    }
}
