package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicPlanUseCase;

/** Answer of {@code GET /api/v1/plan} (RF19, S6). */
public record ClinicPlanResponse(
        String plan,
        String expiresOn,
        boolean expiringSoon,
        UsageResponse usage,
        String contactEmail) {

    public static ClinicPlanResponse from(GetClinicPlanUseCase.ClinicPlanView view) {
        return new ClinicPlanResponse(
                view.plan(),
                view.expiresOn(),
                view.expiringSoon(),
                new UsageResponse(
                        view.usage().appointmentsThisMonth(),
                        view.usage().appointmentLimit(),
                        view.usage().activeDentists(),
                        view.usage().dentistLimit()),
                view.contactEmail());
    }

    public record UsageResponse(
            long appointmentsThisMonth,
            Integer appointmentLimit,
            long activeDentists,
            Integer dentistLimit) {
    }
}
