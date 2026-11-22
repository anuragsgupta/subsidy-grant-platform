package com.govgrants.subsidygrant.common.exception;

import org.springframework.http.HttpStatus;

/** 400 — malformed input that bean validation cannot express (e.g. FILE_TOO_LARGE). */
public class BadRequestException extends BusinessException {

    public BadRequestException(String errorCode, String message) {
        super(HttpStatus.BAD_REQUEST, errorCode, message);
    }
}
