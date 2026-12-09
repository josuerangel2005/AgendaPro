package co.edu.unipamplona.villadent.modules.users.infrastructure.web;

import jakarta.validation.constraints.NotBlank;

/** Body of the second step of the email-code change: the mailed code and the new password. */
public record ConfirmPasswordChangeCodeRequest(
        @NotBlank(message = "El código es obligatorio.") String code,
        @NotBlank(message = "La contraseña nueva es obligatoria.") String newPassword) {
}
