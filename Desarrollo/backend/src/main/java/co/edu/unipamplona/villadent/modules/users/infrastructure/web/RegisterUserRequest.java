package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.Set;

public record RegisterUserRequest(
        @NotBlank(message = "El nombre es obligatorio.") String name,
        @NotBlank(message = "El correo es obligatorio.") String email,
        @NotBlank(message = "La contraseña es obligatoria.") String password,
        @NotEmpty(message = "Debes asignar al menos un rol.") Set<Role> roles) {

    public RegisterUserRequest(String name, String email, String password, Role role) {
        this(name, email, password, Set.of(role));
    }

    @JsonCreator
    public static RegisterUserRequest of(
            @JsonProperty("name") String name,
            @JsonProperty("email") String email,
            @JsonProperty("password") String password,
            @JsonProperty("roles") Set<Role> roles,
            @JsonProperty("role") Role role) {
        Set<Role> effective = roles == null || roles.isEmpty()
                ? (role == null ? null : Set.of(role))
                : roles;
        return new RegisterUserRequest(name, email, password, effective);
    }
}
