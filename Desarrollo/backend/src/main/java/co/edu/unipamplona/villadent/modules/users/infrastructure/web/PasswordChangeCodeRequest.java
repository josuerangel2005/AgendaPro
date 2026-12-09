package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import jakarta.validation.constraints.NotBlank;

/** Body of the first step of the email-code change: the current password. */
public record PasswordChangeCodeRequest(
        @NotBlank(message = "La contraseña actual es obligatoria.") String currentPassword) {
}
