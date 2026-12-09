package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import jakarta.validation.constraints.NotBlank;

/** Confirms a clinic deletion by repeating the clinic slug, the way the UI asks for it. */
public record DeleteClinicRequest(
        @NotBlank(message = "El slug de confirmación es obligatorio.") String confirmSlug) {
}
