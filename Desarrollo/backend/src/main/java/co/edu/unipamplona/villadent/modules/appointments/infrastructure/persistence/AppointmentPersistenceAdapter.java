package co.edu.unipamplona.villadent.modules.appointments.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentStatus;
import co.edu.unipamplona.villadent.modules.appointments.domain.error.SlotTakenException;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Repository;

@Repository
public class AppointmentPersistenceAdapter implements AppointmentRepository {

    private final AppointmentJpaRepository appointments;
    private final AppointmentPersistenceMapper mapper;

    @PersistenceContext
    private EntityManager entityManager;

    public AppointmentPersistenceAdapter(
            AppointmentJpaRepository appointments,
            AppointmentPersistenceMapper mapper) {
        this.appointments = appointments;
        this.mapper = mapper;
    }

    @Override
    public Optional<Appointment> findById(Long id) {
        return appointments.findById(id).map(mapper::toDomain);
    }

    @Override
    public Optional<Appointment> findByTokenHash(String tokenHash) {
        return appointments.findByTokenHash(tokenHash).map(mapper::toDomain);
    }

    @Override
    public List<Appointment> findByDentistIdAndDate(Long dentistId, LocalDate date) {
        return appointments.findByDentistIdAndDate(dentistId, date).stream()
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public List<Appointment> findByPatientId(Long patientId) {
        return appointments.findByPatientId(patientId).stream()
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public List<Appointment> findByDate(LocalDate date) {
        return appointments.findByDate(date).stream().map(mapper::toDomain).toList();
    }

    @Override
    public List<Appointment> findForReport(LocalDate from, LocalDate to, Long dentistId) {
        return appointments.findForReport(from, to, dentistId).stream()
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public long countActiveFrom(Long dentistId, LocalDate from) {
        return appointments.countByDentistIdAndDateGreaterThanEqualAndStatusIn(
                dentistId, from, occupyingStatuses());
    }

    @Override
    public long countActiveByPatientFrom(Long patientId, LocalDate from) {
        return appointments.countByPatientIdAndDateGreaterThanEqualAndStatusIn(
                patientId, from, occupyingStatuses());
    }

    @Override
    public long countInMonth(LocalDate from, LocalDate to) {
        return appointments.countByDateBetweenAndStatusNot(
                from, to, AppointmentStatus.CANCELADA);
    }

    @Override
    public void lockClinicForBooking() {
        Long clinicId = TenantContext.requireClinicId();
        entityManager.createNativeQuery("""
                select id_clinica from clinicas where id_clinica = :clinicId for update
                """)
                .setParameter("clinicId", clinicId)
                .getSingleResult();
    }

    @Override
    public long count() {
        return appointments.count();
    }

    @Override
    public String nextCode() {
        // The counter lives in the clinic row, so one UPDATE per booking serialises
        // the increment of that clinic only and never hands out the same code twice.
        Long clinicId = TenantContext.requireClinicId();
        String code = (String) entityManager.createNativeQuery("""
                UPDATE clinicas
                   SET siguiente_cita = siguiente_cita + 1
                 WHERE id_clinica = :clinicId
             RETURNING prefijo_cita || '-' || lpad(
                 (siguiente_cita - 1)::text,
                 GREATEST(4, length((siguiente_cita - 1)::text)),
                 '0')
                """)
                .setParameter("clinicId", clinicId)
                .getSingleResult();
        return code;
    }

    @Override
    public Appointment save(Appointment appointment) {
        AppointmentJpaEntity entity = appointment.id() == null
                ? new AppointmentJpaEntity()
                : appointments.findById(appointment.id()).orElseGet(AppointmentJpaEntity::new);
        mapper.updateEntity(appointment, entity);
        if (appointment.id() == null) {
            // Serializes concurrent bookings of the same dentist so the exclusion constraint
            // reports a conflict instead of a PostgreSQL deadlock between two inserts.
            entityManager.createNativeQuery("select pg_advisory_xact_lock(?)")
                    .setParameter(1, 7_000_000L + appointment.dentistId())
                    .getSingleResult();
        }
        try {
            return mapper.toDomain(appointments.saveAndFlush(entity));
        } catch (DataIntegrityViolationException exception) {
            if (isExclusionViolation(exception)) {
                throw new SlotTakenException(appointment.conflictMessage());
            }
            throw exception;
        }
    }

    private static List<AppointmentStatus> occupyingStatuses() {
        return List.of(
                AppointmentStatus.PENDIENTE,
                AppointmentStatus.CONFIRMADA,
                AppointmentStatus.REPROGRAMADA);
    }

    private static boolean isExclusionViolation(Throwable throwable) {
        Throwable current = throwable;
        while (current != null) {
            if (current instanceof SQLException sqlException
                    && "23P01".equals(sqlException.getSQLState())) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }
}
