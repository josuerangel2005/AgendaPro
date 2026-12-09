package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import java.time.LocalDate;

/** Platform administration: changes the subscription plan of a clinic (RF19, S4). */
public interface ChangeClinicPlanUseCase {

    PlatformClinicSummary change(long clinicId, ChangeClinicPlanCommand command);

    /**
     * The requested plan and its expiry.
     *
     * <p>{@code expiresOn} is only meaningful for {@link ClinicPlan#PRO}: {@code null}
     * means the plan never expires. {@link ClinicPlan#GRATIS} clears any expiry.
     */
    record ChangeClinicPlanCommand(ClinicPlan plan, LocalDate expiresOn) {
    }
}
