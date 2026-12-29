package org.springframework.web.server;
import java.lang.annotation.*;
import org.springframework.http.*;
public class ResponseStatusException extends RuntimeException {
  private final HttpStatusCode s; public ResponseStatusException(HttpStatusCode s) { this(s, null); } public ResponseStatusException(HttpStatusCode s, String m) { super(m); this.s = s; }
  public HttpStatusCode getStatusCode() { return s; } }
