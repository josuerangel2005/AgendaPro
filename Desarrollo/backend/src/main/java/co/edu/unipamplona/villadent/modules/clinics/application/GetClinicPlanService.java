package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ClinicAppointmentUsageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicPlanUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ClinicDentistUsageUseCase;
import java.time.Clock;
import java.util.function.LongSupplier;

/**
 * Builds the plan view of the clinic of the request (RF19, S6).
 *
 * <p>The plan is the effective one: an expired Pro answers Gratis. The usage counts come
 * from each owning module through its driver port, so this service never reaches into
 * another module's repository.
 */
public class GetClinicPlanService implements GetClinicPlanUseCase {

    private final ClinicRepository clinics;
    private final ClinicAppointmentUsageUseCase appointmentUsage;
    private final ClinicDentistUsageUseCase dentistUsage;
    private final Clock clock;
    private final LongSupplier clinicId;
    private final String contactEmail;

    public GetClinicPlanService(
            ClinicRepository clinics,
            ClinicAppointmentUsageUseCase appointmentUsage,
            ClinicDentistUsageUseCase dentistUsage,
            Clock clock,
            LongSupplier clinicId,
            String contactEmail) {
        this.clinics = clinics;
        this.appointmentUsage = appointmentUsage;
        this.dentistUsage = dentistUsage;
        this.clock = clock;
        this.clinicId = clinicId;
        this.contactEmail = contactEmail;
    }

    @Override
    public ClinicPlanView plan() {
        Clinic clinic = clinics.findById(clinicId.getAsLong())
                .orElseThrow(ClinicNotFoundException::new);
        ClinicPlan effective = clinic.effectivePlan(clock);
        String expiresOn = effective == ClinicPlan.PRO && clinic.planExpiresOn() != null
                ? clinic.planExpiresOn().toString()
                : null;
        return new ClinicPlanView(
                effective.name(),
                expiresOn,
                clinic.isExpiringSoon(clock),
                new Usage(
                        appointmentUsage.appointmentsThisMonth(),
                        effective.appointmentLimit(),
                        dentistUsage.activeDentists(),
                        effective.dentistLimit()),
                contactEmail);
    }
}
