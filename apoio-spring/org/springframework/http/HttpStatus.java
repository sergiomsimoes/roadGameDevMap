package org.springframework.http;
import java.lang.annotation.*;
public enum HttpStatus implements HttpStatusCode { OK(200), CREATED(201), ACCEPTED(202), NO_CONTENT(204), BAD_REQUEST(400), UNAUTHORIZED(401), FORBIDDEN(403), NOT_FOUND(404), CONFLICT(409), UNPROCESSABLE_ENTITY(422), INTERNAL_SERVER_ERROR(500); private final int v; HttpStatus(int v) { this.v = v; } public int value() { return v; } }
