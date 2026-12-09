package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/**
 * The plan of the clinic of the current request, its usage and the platform contact
 * (RF19, S6). The staff panel reads it to show the «Plan» section.
 */
public interface GetClinicPlanUseCase {

    ClinicPlanView plan();

    /**
     * {@code plan} is the effective plan: an expired Pro clinic answers {@code GRATIS}.
     * {@code expiresOn} is null unless the effective plan is Pro.
     */
    record ClinicPlanView(
            String plan,
            String expiresOn,
            boolean expiringSoon,
            Usage usage,
            String contactEmail) {
    }

    /** Limits are {@code null} when the plan has no limit. */
    record Usage(
            long appointmentsThisMonth,
            Integer appointmentLimit,
            long activeDentists,
            Integer dentistLimit) {
    }
}
