package org.springframework.http;
import java.lang.annotation.*;
public class ResponseEntity<T> {
  private final T body; private final int status;
  public ResponseEntity(HttpStatusCode s) { this(null, s); }
  public ResponseEntity(T b, HttpStatusCode s) { body = b; status = s.value(); }
  public T getBody() { return body; }
  public HttpStatusCode getStatusCode() { return HttpStatusCode.valueOf(status); }
  public static BodyBuilder status(HttpStatusCode s) { return new BodyBuilder(s.value()); }
  public static BodyBuilder status(int s) { return new BodyBuilder(s); }
  public static BodyBuilder ok() { return status(200); }
  public static <T> ResponseEntity<T> ok(T b) { return ok().body(b); }
  public static <T> ResponseEntity<T> of(java.util.Optional<T> o) { return o.isPresent() ? ok(o.get()) : ResponseEntity.<T>of404(); }
  private static <T> ResponseEntity<T> of404() { return notFound().build(); }
  public static BodyBuilder created(java.net.URI u) { return status(201); }
  public static BodyBuilder accepted() { return status(202); }
  public static HeadersBuilder<?> noContent() { return status(204); }
  public static BodyBuilder badRequest() { return status(400); }
  public static HeadersBuilder<?> notFound() { return status(404); }
  public static class HeadersBuilder<B> { final int s; HeadersBuilder(int s) { this.s = s; } public <T> ResponseEntity<T> build() { return new ResponseEntity<T>(null, HttpStatusCode.valueOf(s)); } }
  public static class BodyBuilder extends HeadersBuilder<BodyBuilder> { BodyBuilder(int s) { super(s); } public <T> ResponseEntity<T> body(T b) { return new ResponseEntity<T>(b, HttpStatusCode.valueOf(s)); } }
}
