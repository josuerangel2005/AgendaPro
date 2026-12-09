package co.edu.unipamplona.villadent.modules.appointments.application;

import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.appointments.domain.error.ActiveAppointmentExistsException;
import co.edu.unipamplona.villadent.modules.appointments.domain.error.ClinicClosedException;
import co.edu.unipamplona.villadent.modules.appointments.domain.error.DataConsentRequiredException;
import co.edu.unipamplona.villadent.modules.appointments.domain.error.OutsideClinicHoursException;
import co.edu.unipamplona.villadent.modules.appointments.domain.error.SlotTakenException;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.Appointment;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentOrigin;
import co.edu.unipamplona.villadent.modules.appointments.domain.model.AppointmentStatus;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.AppointmentResult;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase.BookAppointmentCommand;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicScheduleUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.DentistResult;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ListSchedulesUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ScheduleResult;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.PatientResult;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.RecordPatientDataConsentUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ResolvePatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ResolvePatientUseCase.ResolvePatientCommand;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.FindProcedureUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.ProcedureResult;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.ScheduleReminderUseCase;
import co.edu.unipamplona.villadent.modules.verification.domain.ports.drivers.ConsumeVerificationTokenUseCase;
import co.edu.unipamplona.villadent.support.ClinicScheduleFixture;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class BookAppointmentServiceTest {

    private static final LocalDate MONDAY = LocalDate.of(2026, 10, 26);
    /** The clinic opens Monday to Friday and Sunday, so Saturday has no shifts at all. */
    private static final LocalDate SATURDAY = LocalDate.of(2026, 10, 31);
    private static final String SATURDAY_CLOSED = "La clínica no abre los sábados. Elige otro día.";
    /** The clinic's own Monday windows, named by the out-of-hours rejection. */
    private static final String MONDAY_OUTSIDE_CLINIC_HOURS =
            "La clínica no atiende a esa hora: lunes 08:00-12:00 y 14:00-18:00.";
    private static final Clock CLOCK = Clock.fixed(
            Instant.parse("2026-10-23T12:00:00Z"), ZoneId.of("America/Bogota"));

    @Mock
    private FindDentistUseCase dentists;

    @Mock
    private ListSchedulesUseCase schedules;

    @Mock
    private FindProcedureUseCase procedures;

    @Mock
    private ResolvePatientUseCase patients;

    @Mock
    private AppointmentRepository appointments;

    @Mock
    private ScheduleReminderUseCase scheduleReminder;

    @Mock
    private ConsumeVerificationTokenUseCase verificationTokens;

    @Mock
    private RecordPatientDataConsentUseCase consentRecorder;

    @Mock
    private GetClinicScheduleUseCase clinicSchedules;

    @Mock
    private RecordAuditEntryUseCase audit;

    private static final long CLINIC_ID = 1L;

    private final ClinicZonePort zones = () -> ZoneId.of("America/Bogota");

    /** No plan limit in this unit test; the limit has its own integration case. */
    private final co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicPlanPort
            plans = () -> null;

    private BookAppointmentService service;

    @BeforeEach
    void setUp() {
        service = new BookAppointmentService(
                dentists, procedures, patients, appointments, scheduleReminder, verificationTokens,
                consentRecorder, CLOCK, zones,
                new EffectiveAvailability(schedules, clinicSchedules, () -> CLINIC_ID),
                audit, plans);
    }

    private void activeDentistAndProcedure(int durationMinutes) {
        when(dentists.findById(1L)).thenReturn(Optional.of(
                new DentistResult(1L, "Dra. Laura Villamizar", "Odontología general", null, true)));
        when(procedures.findById(2L)).thenReturn(Optional.of(
                new ProcedureResult(2L, "Limpieza", durationMinutes, true)));
        when(schedules.listByDentist(1L)).thenReturn(List.of(
                new ScheduleResult(1L, 1L, 1, LocalTime.of(8, 0), LocalTime.of(12, 0), true)));
        when(clinicSchedules.getSchedule(CLINIC_ID)).thenReturn(ClinicScheduleFixture.villadent());
        when(appointments.findByDentistIdAndDate(1L, MONDAY)).thenReturn(List.of());
    }

    /**
     * A dentist row left over from before the clinic closed at 18:00. The clinic keeps
     * its 08:00-12:00 and 14:00-18:00 shifts, so that row is not effective availability.
     */
    private void legacyEveningSchedule() {
        when(dentists.findById(1L)).thenReturn(Optional.of(
                new DentistResult(1L, "Dra. Laura Villamizar", "Odontología general", null, true)));
        when(procedures.findById(2L)).thenReturn(Optional.of(
                new ProcedureResult(2L, "Limpieza", 30, true)));
        when(schedules.listByDentist(1L)).thenReturn(List.of(
                new ScheduleResult(9L, 1L, 1, LocalTime.of(19, 0), LocalTime.of(20, 0), true)));
        when(clinicSchedules.getSchedule(CLINIC_ID)).thenReturn(ClinicScheduleFixture.villadent());
        when(appointments.findByDentistIdAndDate(1L, MONDAY)).thenReturn(List.of());
    }

    private BookAppointmentCommand command(LocalTime time, AppointmentOrigin origin) {
        return command(MONDAY, time, origin);
    }

    private BookAppointmentCommand command(LocalDate date, LocalTime time, AppointmentOrigin origin) {
        String verificationToken = origin == AppointmentOrigin.WEB ? "verification-token" : null;
        return new BookAppointmentCommand(
                "Ana María Rueda", "3001234567", 1L, 2L, date, time, origin, verificationToken,
                origin == AppointmentOrigin.WEB);
    }

    /**
     * A Saturday: the clinic has no shifts that weekday, so no dentist row can exist for it.
     * The dentist and the procedure are otherwise perfectly bookable.
     */
    private void closedSaturday() {
        when(dentists.findById(1L)).thenReturn(Optional.of(
                new DentistResult(1L, "Dra. Laura Villamizar", "Odontología general", null, true)));
        when(procedures.findById(2L)).thenReturn(Optional.of(
                new ProcedureResult(2L, "Limpieza", 30, true)));
        when(clinicSchedules.getSchedule(CLINIC_ID)).thenReturn(ClinicScheduleFixture.villadent());
        when(appointments.findByDentistIdAndDate(1L, SATURDAY)).thenReturn(List.of());
    }

    @Test
    @DisplayName("CP-RF07-02: rejects a second active appointment for the same patient")
    void rejectsASecondActiveAppointment() {
        activeDentistAndProcedure(30);
        when(patients.resolve(new ResolvePatientCommand("Ana María Rueda", "3001234567")))
                .thenReturn(new PatientResult(5L, "Ana María Rueda", "3001234567", true));
        when(appointments.countActiveByPatientFrom(5L, LocalDate.of(2026, 10, 23))).thenReturn(1L);

        assertThatThrownBy(() -> service.book(command(LocalTime.of(9, 0), AppointmentOrigin.WEB)))
                .isInstanceOf(ActiveAppointmentExistsException.class)
                .hasMessage(ActiveAppointmentExistsException.MESSAGE);

        verify(appointments, never()).save(any());
    }

    @Test
    @DisplayName("CP-RF04-03: does not offer a 60-minute slot when only 30 minutes are free")
    void doesNotChooseASlotThatDoesNotFit() {
        activeDentistAndProcedure(60);
        when(appointments.findByDentistIdAndDate(1L, MONDAY)).thenReturn(List.of(
                new Appointment(
                        null,
                        "VD-1001",
                        8L,
                        1L,
                        2L,
                        MONDAY,
                        LocalTime.of(9, 30),
                        30,
                        AppointmentStatus.CONFIRMADA,
                        AppointmentOrigin.WEB,
                        null)));

        assertThatThrownBy(() -> service.book(command(LocalTime.of(9, 0), AppointmentOrigin.WEB)))
                .isInstanceOf(SlotTakenException.class)
                .hasMessage(Appointment.PUBLIC_CONFLICT);
    }

    @Test
    @DisplayName("CP-RF07-04: rejects a public booking at 19:00 when the clinic closes at 18:00")
    void rejectsAPublicBookingOutsideTheClinicHours() {
        legacyEveningSchedule();

        assertThatThrownBy(() -> service.book(command(LocalTime.of(19, 0), AppointmentOrigin.WEB)))
                .isInstanceOf(OutsideClinicHoursException.class)
                .hasMessage(MONDAY_OUTSIDE_CLINIC_HOURS);

        verify(appointments, never()).save(any());
        verify(scheduleReminder, never()).schedule(any());
        verify(verificationTokens, never()).consume(any(), any());
    }

    @Test
    @DisplayName("CP-RF07-05: rejects a manual Saturday booking as CLINIC_CLOSED")
    void rejectsAManualSaturdayBookingAsClinicClosed() {
        closedSaturday();

        assertThatThrownBy(() -> service.book(command(SATURDAY, LocalTime.of(9, 0), AppointmentOrigin.MANUAL)))
                .isInstanceOf(ClinicClosedException.class)
                .hasMessage(SATURDAY_CLOSED);

        verify(appointments, never()).save(any());
        verify(appointments, never()).nextCode();
        verify(scheduleReminder, never()).schedule(any());
    }

    @Test
    @DisplayName("CP-RF07-05: the public origin answers the same closed-day message")
    void rejectsAPublicSaturdayBookingAsClinicClosed() {
        closedSaturday();

        assertThatThrownBy(() -> service.book(command(SATURDAY, LocalTime.of(9, 0), AppointmentOrigin.WEB)))
                .isInstanceOf(ClinicClosedException.class)
                .hasMessage(SATURDAY_CLOSED);

        verify(appointments, never()).save(any());
        verify(patients, never()).resolve(any());
        verify(verificationTokens, never()).consume(any(), any());
    }

    @Test
    @DisplayName("CP-RF07-04: rejects a manual booking at 19:00 when the clinic closes at 18:00")
    void rejectsAManualBookingOutsideTheClinicHours() {
        legacyEveningSchedule();

        assertThatThrownBy(() -> service.book(command(LocalTime.of(19, 0), AppointmentOrigin.MANUAL)))
                .isInstanceOf(OutsideClinicHoursException.class)
                .hasMessage(MONDAY_OUTSIDE_CLINIC_HOURS);

        verify(appointments, never()).save(any());
        verify(appointments, never()).nextCode();
        verify(scheduleReminder, never()).schedule(any());
    }

    @Test
    void storesTheProcedureDurationAndThePublicConflictMessage() {
        activeDentistAndProcedure(45);
        when(patients.resolve(any())).thenReturn(
                new PatientResult(5L, "Ana María Rueda", "3001234567", true));
        when(appointments.countActiveByPatientFrom(5L, LocalDate.of(2026, 10, 23))).thenReturn(0L);
        when(appointments.nextCode()).thenReturn("VD-1001");
        when(appointments.save(any(Appointment.class))).thenAnswer(invocation -> {
            Appointment appointment = invocation.getArgument(0);
            return new Appointment(
                    7L,
                    appointment.code(),
                    appointment.patientId(),
                    appointment.dentistId(),
                    appointment.procedureId(),
                    appointment.date(),
                    appointment.time(),
                    appointment.durationMinutes(),
                    appointment.status(),
                    appointment.origin(),
                    appointment.tokenHash());
        });

        AppointmentResult result = service.book(command(LocalTime.of(10, 0), AppointmentOrigin.WEB));

        assertThat(result.id()).isEqualTo(7L);
        assertThat(result.code()).isEqualTo("VD-1001");
        assertThat(result.durationMinutes()).isEqualTo(45);
        assertThat(result.status()).isEqualTo(AppointmentStatus.PENDIENTE);
        assertThat(result.dentistName()).isEqualTo("Dra. Laura Villamizar");

        ArgumentCaptor<Appointment> saved = ArgumentCaptor.forClass(Appointment.class);
        verify(appointments).save(saved.capture());
        assertThat(saved.getValue().origin()).isEqualTo(AppointmentOrigin.WEB);
        assertThat(saved.getValue().durationMinutes()).isEqualTo(45);
        verify(scheduleReminder).schedule(7L);
        verify(consentRecorder).record(
                new RecordPatientDataConsentUseCase.RecordPatientDataConsentCommand(5L, 7L, true));
    }

    @Test
    @DisplayName("CP-RF16-01: rejects a public booking without the data authorization")
    void rejectsAPublicBookingWithoutDataConsent() {
        BookAppointmentCommand withoutConsent = new BookAppointmentCommand(
                "Ana María Rueda", "3001234567", 1L, 2L, MONDAY, LocalTime.of(9, 0),
                AppointmentOrigin.WEB, "verification-token", false);

        assertThatThrownBy(() -> service.book(withoutConsent))
                .isInstanceOf(DataConsentRequiredException.class)
                .hasMessage(DataConsentRequiredException.MESSAGE);

        verify(appointments, never()).save(any());
        verify(consentRecorder, never()).record(any());
    }

    @Test
    @DisplayName("CP-RF16-01: a staff booking keeps working without any consent")
    void allowsAStaffBookingWithoutDataConsent() {
        activeDentistAndProcedure(30);
        when(patients.resolve(new ResolvePatientCommand("Ana María Rueda", "3001234567")))
                .thenReturn(new PatientResult(5L, "Ana María Rueda", "3001234567", true));
        when(appointments.nextCode()).thenReturn("VD-1001");
        when(appointments.save(any())).thenAnswer(invocation -> {
            Appointment appointment = invocation.getArgument(0);
            return new Appointment(
                    7L, appointment.code(), appointment.patientId(), appointment.dentistId(),
                    appointment.procedureId(), appointment.date(), appointment.time(),
                    appointment.durationMinutes(), appointment.status(), appointment.origin(),
                    appointment.tokenHash());
        });

        AppointmentResult result = service.book(command(LocalTime.of(9, 0), AppointmentOrigin.MANUAL));

        assertThat(result.origin()).isEqualTo(AppointmentOrigin.MANUAL);
        verify(consentRecorder, never()).record(any());
    }

    @Test
    void usesTheStaffConflictMessageForManualBookings() {
        activeDentistAndProcedure(30);
        when(appointments.findByDentistIdAndDate(1L, MONDAY)).thenReturn(List.of(
                new Appointment(
                        null,
                        "VD-1001",
                        8L,
                        1L,
                        2L,
                        MONDAY,
                        LocalTime.of(9, 0),
                        30,
                        AppointmentStatus.CONFIRMADA,
                        AppointmentOrigin.WEB,
                        null)));

        assertThatThrownBy(() -> service.book(command(LocalTime.of(9, 0), AppointmentOrigin.MANUAL)))
                .isInstanceOf(SlotTakenException.class)
                .hasMessage(Appointment.STAFF_CONFLICT);
    }
}
