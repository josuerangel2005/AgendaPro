package co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AppointmentRepository {

    Optional<Appointment> findById(Long id);

    Optional<Appointment> findByTokenHash(String tokenHash);

    List<Appointment> findByDentistIdAndDate(Long dentistId, LocalDate date);

    List<Appointment> findByPatientId(Long patientId);

    List<Appointment> findByDate(LocalDate date);

    List<Appointment> findForReport(LocalDate from, LocalDate to, Long dentistId);

    long countActiveFrom(Long dentistId, LocalDate from);

    long countActiveByPatientFrom(Long patientId, LocalDate from);

    /**
     * Appointments whose date falls in the month, cancelled excluded (RF19): they are
     * the ones the Gratis plan counts against its monthly limit.
     */
    long countInMonth(LocalDate from, LocalDate to);

    /**
     * Locks the clinic row for the rest of the booking transaction, so two concurrent
     * bookings cannot both read the same monthly count and both pass the limit.
     */
    void lockClinicForBooking();

    String nextCode();

    /** Total number of stored appointments, in any status. */
    long count();

    Appointment save(Appointment appointment);
}
