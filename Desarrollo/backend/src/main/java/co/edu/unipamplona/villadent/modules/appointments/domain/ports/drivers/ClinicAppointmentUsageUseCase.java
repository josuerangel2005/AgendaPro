package co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers;

/** Appointments of the current month of the clinic of the request, for the plan view (RF19). */
public interface ClinicAppointmentUsageUseCase {

    /** Appointments whose date falls in the current month of the clinic, cancelled excluded. */
    long appointmentsThisMonth();
}
