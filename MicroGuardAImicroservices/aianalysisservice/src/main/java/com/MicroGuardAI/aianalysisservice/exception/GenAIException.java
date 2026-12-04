package com.MicroGuardAI.aianalysisservice.exception;

import org.springframework.http.HttpStatus;

/** The GenAI service failed or is unavailable. {@code message} is safe to show to users. */
public class GenAIException extends RuntimeException {
    private final HttpStatus status;

    public GenAIException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus getStatus() { return status; }
}
