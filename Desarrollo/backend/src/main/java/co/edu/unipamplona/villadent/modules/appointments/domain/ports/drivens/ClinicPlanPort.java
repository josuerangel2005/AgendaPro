package co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens;

/** Plan rules of the clinic that owns the appointment being handled (RF19). */
public interface ClinicPlanPort {

    /** Monthly appointment limit, or {@code null} when the effective plan has no limit. */
    Integer appointmentLimit();
}
