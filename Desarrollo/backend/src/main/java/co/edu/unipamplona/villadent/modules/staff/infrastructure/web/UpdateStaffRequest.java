package co.edu.unipamplona.villadent.modules.staff.infrastructure.web;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Set;

public record UpdateStaffRequest(
        @NotBlank(message = "El nombre es obligatorio.") String name,
        @NotBlank(message = "El correo es obligatorio.") @Email(message = "El correo no es válido.") String email,
        String specialty,
        @Size(min = 1, message = "Debes asignar al menos un rol.") Set<Role> roles) {

    public UpdateStaffRequest(String name, String email, String specialty) {
        this(name, email, specialty, null);
    }
}
