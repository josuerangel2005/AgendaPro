package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * Body of {@code PATCH /api/v1/platform/clinics/{id}/plan} (RF19, S4).
 *
 * <p>{@code expiresOn} only applies to {@link ClinicPlan#PRO}: {@code null} keeps the plan
 * without expiry, and {@link ClinicPlan#GRATIS} clears it.
 */
public record UpdateClinicPlanRequest(
        @NotNull(message = "El plan es obligatorio.")
        ClinicPlan plan,
        LocalDate expiresOn) {
}
