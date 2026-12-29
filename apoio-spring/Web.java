// Imita o caminho de uma requisição no Spring: acha o método pelo endereço, converte os parâmetros e escreve status e corpo.
import java.lang.annotation.Annotation;
import java.lang.reflect.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.stereotype.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public class Web {
  static class Recusa extends RuntimeException { final int status; Recusa(int s) { status = s; } }
  public static void pede(Object c, String metodo, String url) { pede(c, null, metodo, url, null); }
  public static void pede(Object c, String metodo, String url, Object corpo) { pede(c, null, metodo, url, corpo); }
  public static void pede(Object c, Object erros, String metodo, String url, Object corpo) {
    try { responde(c, erros, metodo, url, corpo); } catch (Recusa r) { System.out.println(r.status); } catch (ReflectiveOperationException e) { throw new RuntimeException(e); }
  }
  static void responde(Object c, Object erros, String metodo, String url, Object corpo) throws ReflectiveOperationException {
    // Sem @RestController, o Spring nem fica sabendo da classe.
    if (!c.getClass().isAnnotationPresent(RestController.class)) throw new Recusa(404);
    String[] u = url.split("\\?", 2); String base = c.getClass().isAnnotationPresent(RequestMapping.class) ? um(c.getClass().getAnnotation(RequestMapping.class)) : "";
    Method achei = null; Map<String, String> partes = new HashMap<>(); boolean outro = false; int melhor = 99;
    for (Method m : c.getClass().getDeclaredMethods()) for (Annotation a : m.getAnnotations()) {
      String n = a.annotationType().getSimpleName(); if (!n.matches("(Get|Post|Put|Patch|Delete)Mapping")) continue;
      var p = casa(junta(base, um(a)), u[0]); if (p == null) continue;
      if (!n.toUpperCase().startsWith(metodo)) { outro = true; continue; }
      if (p.size() < melhor) { melhor = p.size(); achei = m; partes = p; }
    }
    if (achei == null) throw new Recusa(outro ? 405 : 404);
    Object[] v = new Object[achei.getParameterCount()]; Parameter[] ps = achei.getParameters();
    for (int i = 0; i < v.length; i++) v[i] = valor(ps[i], partes, u.length > 1 ? u[1] : "", corpo);
    achei.setAccessible(true);
    try { mostra(achei, achei.invoke(c, v)); }
    catch (InvocationTargetException e) {
      Throwable t = e.getCause();
      if (erros != null && erros.getClass().isAnnotationPresent(RestControllerAdvice.class)) for (Method m : erros.getClass().getDeclaredMethods()) {
        var h = m.getAnnotation(ExceptionHandler.class); if (h == null) continue;
        boolean serve = Arrays.stream(h.value().length > 0 ? h.value() : m.getParameterTypes()).anyMatch(x -> x.isInstance(t)); if (!serve) continue;
        m.setAccessible(true); mostra(m, m.getParameterCount() == 0 ? m.invoke(erros) : m.invoke(erros, t)); return;
      }
      if (t instanceof ResponseStatusException r) throw new Recusa(r.getStatusCode().value());
      var s = t.getClass().getAnnotation(ResponseStatus.class); if (s != null) throw new Recusa(cod(s));
      if (t instanceof RuntimeException r) throw r;
      throw new RuntimeException(t);
    }
  }
  static int cod(ResponseStatus s) { return s.value() != HttpStatus.INTERNAL_SERVER_ERROR ? s.value().value() : s.code().value(); }
  static void mostra(Method m, Object r) {
    int s = 200; if (m.isAnnotationPresent(ResponseStatus.class)) s = cod(m.getAnnotation(ResponseStatus.class));
    if (r instanceof ResponseEntity<?> e) { s = e.getStatusCode().value(); r = e.getBody(); }
    System.out.println((s + " " + (r == null ? "" : r instanceof String t ? t : json(r))).trim());
  }
  static String um(Annotation a) throws ReflectiveOperationException {
    String[] v = (String[]) a.annotationType().getMethod("value").invoke(a); if (v.length == 0) v = (String[]) a.annotationType().getMethod("path").invoke(a);
    return v.length == 0 ? "" : v[0];
  }
  static String junta(String a, String b) { String s = "/" + a + "/" + b; s = s.replaceAll("/+", "/"); return s.length() > 1 && s.endsWith("/") ? s.substring(0, s.length() - 1) : s; }
  static Map<String, String> casa(String molde, String url) {
    String[] a = molde.split("/"), b = url.split("/"); if (a.length != b.length) return null; var r = new HashMap<String, String>();
    for (int i = 0; i < a.length; i++) if (a[i].startsWith("{") && a[i].endsWith("}")) r.put(a[i].substring(1, a[i].length() - 1), b[i]); else if (!a[i].equals(b[i])) return null;
    return r;
  }
  static Object valor(Parameter p, Map<String, String> partes, String busca, Object corpo) {
    var pv = p.getAnnotation(PathVariable.class); var rp = p.getAnnotation(RequestParam.class);
    if (pv != null) { String n = nome(pv.value(), pv.name(), p); if (!partes.containsKey(n)) throw new IllegalStateException("O endereço não tem a parte {" + n + "}"); return converte(partes.get(n), p.getType()); }
    if (p.isAnnotationPresent(RequestBody.class)) {
      if (corpo == null || !p.getType().isInstance(corpo)) throw new Recusa(400);
      if (p.isAnnotationPresent(Valid.class) && !valido(corpo)) throw new Recusa(400);
      return corpo;
    }
    String n = rp == null ? p.getName() : nome(rp.value(), rp.name(), p), v = null;
    for (String q : busca.split("&")) if (q.startsWith(n + "=")) v = java.net.URLDecoder.decode(q.substring(n.length() + 1), java.nio.charset.StandardCharsets.UTF_8);
    if (rp != null && (v == null || v.isEmpty()) && !rp.defaultValue().equals("\0")) v = rp.defaultValue();
    if (v == null && p.getType() == Optional.class) return Optional.empty();
    if (v == null && rp != null && rp.required()) throw new Recusa(400);
    if (p.getType() == Optional.class) return Optional.of(v);
    if (v == null) { if (p.getType().isRecord()) try { var k = p.getType().getRecordComponents(); Object[] a = new Object[k.length]; Class<?>[] t = new Class<?>[k.length]; for (int i = 0; i < a.length; i++) { t[i] = k[i].getType(); a[i] = zero(t[i]); } var m = p.getType().getDeclaredConstructor(t); m.setAccessible(true); return m.newInstance(a); } catch (ReflectiveOperationException e) { return null; } if (p.getType().isPrimitive()) throw new Recusa(400); return null; }
    return converte(v, p.getType());
  }
  static Object zero(Class<?> t) { return t == int.class ? (Object) 0 : t == long.class ? (Object) 0L : t == double.class ? (Object) 0.0 : t == boolean.class ? (Object) false : null; }
  static String nome(String a, String b, Parameter p) { return !a.isEmpty() ? a : !b.isEmpty() ? b : p.getName(); }
  static Object converte(String v, Class<?> t) {
    try {
      if (t == int.class || t == Integer.class) return Integer.valueOf(v); if (t == long.class || t == Long.class) return Long.valueOf(v);
      if (t == double.class || t == Double.class) return Double.valueOf(v); if (t == boolean.class || t == Boolean.class) return Boolean.valueOf(v);
      if (t == java.math.BigDecimal.class) return new java.math.BigDecimal(v); return v;
    } catch (NumberFormatException e) { throw new Recusa(400); }
  }
  static boolean valido(Object o) {
    for (Field f : o.getClass().getDeclaredFields()) {
      Object v; try { f.setAccessible(true); v = f.get(o); } catch (ReflectiveOperationException e) { continue; }
      if (f.isAnnotationPresent(NotNull.class) && v == null) return false;
      if (f.isAnnotationPresent(NotBlank.class) && (v == null || v.toString().isBlank())) return false;
      if (f.isAnnotationPresent(NotEmpty.class) && (v == null || v.toString().isEmpty() || v instanceof Collection<?> c && c.isEmpty())) return false;
      if (v instanceof Number n) {
        double d = n.doubleValue();
        if (f.isAnnotationPresent(Positive.class) && d <= 0 || f.isAnnotationPresent(PositiveOrZero.class) && d < 0) return false;
        if (f.isAnnotationPresent(Min.class) && d < f.getAnnotation(Min.class).value() || f.isAnnotationPresent(Max.class) && d > f.getAnnotation(Max.class).value()) return false;
      }
      if (f.isAnnotationPresent(Size.class) && v != null) { int n = v instanceof Collection<?> c ? c.size() : v.toString().length(); var s = f.getAnnotation(Size.class); if (n < s.min() || n > s.max()) return false; }
    }
    return true;
  }
  static String json(Object o) {
    if (o == null || o instanceof Number || o instanceof Boolean) return String.valueOf(o);
    if (o instanceof Collection<?> c) { var j = new StringJoiner(",", "[", "]"); c.forEach(i -> j.add(json(i))); return j.toString(); }
    if (o instanceof Map<?, ?> m) { var j = new StringJoiner(",", "{", "}"); m.forEach((k, v) -> j.add(json(String.valueOf(k)) + ":" + json(v))); return j.toString(); }
    if (o instanceof Record) { var j = new StringJoiner(",", "{", "}"); for (var c : o.getClass().getRecordComponents()) try { var a = c.getAccessor(); a.setAccessible(true); j.add("\"" + c.getName() + "\":" + json(a.invoke(o))); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); } return j.toString(); }
    return "\"" + o.toString().replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
  }
  // Cria as classes anotadas e entrega cada uma a quem pediu no construtor.
  public static Object monta(Class<?>... classes) { return cria(classes[0], classes); }
  static Object cria(Class<?> c, Class<?>[] todas) {
    if (Arrays.stream(new Class<?>[]{ RestController.class, Service.class, Component.class, Repository.class, Controller.class }).noneMatch(a -> c.isAnnotationPresent(a.asSubclass(Annotation.class)))) throw new IllegalStateException("O Spring não achou " + c.getSimpleName() + ". Falta a anotação que diz o papel dela.");
    var k = c.getDeclaredConstructors()[0]; k.setAccessible(true);
    Object[] v = Arrays.stream(k.getParameterTypes()).map(t -> { for (var x : todas) if (t.isAssignableFrom(x)) return cria(x, todas); throw new IllegalStateException("O Spring não sabe criar " + t.getSimpleName()); }).toArray();
    try { return k.newInstance(v); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }
  }
}
