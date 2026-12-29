package jakarta.validation.constraints;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME) public @interface PositiveOrZero { String message() default ""; }
