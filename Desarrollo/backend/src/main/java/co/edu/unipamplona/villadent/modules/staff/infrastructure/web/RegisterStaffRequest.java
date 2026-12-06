package co.edu.unipamplona.villadent.modules.staff.infrastructure.web;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.Set;

public record RegisterStaffRequest(
        @NotBlank(message = "El nombre es obligatorio.") String name,
        @NotBlank(message = "El correo es obligatorio.") @Email(message = "El correo no es válido.") String email,
        @NotBlank(message = "La contraseña es obligatoria.") String password,
        @NotEmpty(message = "Debes asignar al menos un rol.") Set<Role> roles,
        String specialty) {

    public RegisterStaffRequest(String name, String email, String password, Role role, String specialty) {
        this(name, email, password, Set.of(role), specialty);
    }

    @JsonCreator
    public static RegisterStaffRequest of(
            @JsonProperty("name") String name,
            @JsonProperty("email") String email,
            @JsonProperty("password") String password,
            @JsonProperty("roles") Set<Role> roles,
            @JsonProperty("role") Role role,
            @JsonProperty("specialty") String specialty) {
        Set<Role> effective = roles == null || roles.isEmpty()
                ? (role == null ? null : Set.of(role))
                : roles;
        return new RegisterStaffRequest(name, email, password, effective, specialty);
    }
}
