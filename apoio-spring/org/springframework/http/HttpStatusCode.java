package org.springframework.http;
import java.lang.annotation.*;
public interface HttpStatusCode { int value(); static HttpStatusCode valueOf(int c) { return () -> c; } }
