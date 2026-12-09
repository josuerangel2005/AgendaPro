package co.edu.unipamplona.villadent.modules.appointments.infrastructure.config;

import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.appointments.application.AppointmentResultAssembler;
import co.edu.unipamplona.villadent.modules.appointments.application.AttachManageTokenService;
import co.edu.unipamplona.villadent.modules.appointments.application.BookAppointmentService;
import co.edu.unipamplona.villadent.modules.appointments.application.ChangeAppointmentStatusService;
import co.edu.unipamplona.villadent.modules.appointments.application.ClinicAppointmentUsageService;
import co.edu.unipamplona.villadent.modules.appointments.application.DeletePatientDataService;
import co.edu.unipamplona.villadent.modules.appointments.application.EffectiveAvailability;
import co.edu.unipamplona.villadent.modules.appointments.application.GetReminderAppointmentService;
import co.edu.unipamplona.villadent.modules.appointments.application.ManageAppointmentService;
import co.edu.unipamplona.villadent.modules.appointments.application.PatientAppointmentsService;
import co.edu.unipamplona.villadent.modules.appointments.application.RescheduleStaffAppointmentService;
import co.edu.unipamplona.villadent.modules.appointments.application.GetAgendaService;
import co.edu.unipamplona.villadent.modules.appointments.application.GetAppointmentReportService;
import co.edu.unipamplona.villadent.modules.appointments.application.GetAvailabilityService;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.AttachManageTokenUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.BookAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ChangeAppointmentStatusUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ClinicAppointmentUsageUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.DeletePatientDataUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.GetReminderAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ManageAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.PatientAppointmentsUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.RescheduleStaffAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.GetAgendaUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.GetAppointmentReportUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.GetAvailabilityUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicPlanPort;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicScheduleUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ListSchedulesUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.AnonymizePatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.FindPatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.RecordPatientDataConsentUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ResolvePatientUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.FindProcedureUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.CancelReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.GetReminderStatusUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivers.ScheduleReminderUseCase;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ManageTokenGenerator;
import co.edu.unipamplona.villadent.modules.verification.domain.ports.drivers.ConsumeVerificationTokenUseCase;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AppointmentConfig {

    @Bean
    public EffectiveAvailability effectiveAvailability(
            ListSchedulesUseCase schedules,
            GetClinicScheduleUseCase clinicSchedules) {
        return new EffectiveAvailability(schedules, clinicSchedules, TenantContext::requireClinicId);
    }

    @Bean
    public GetAvailabilityUseCase getAvailabilityUseCase(
            FindDentistUseCase dentists,
            FindProcedureUseCase procedures,
            AppointmentRepository appointments,
            Clock clock,
            ClinicZonePort zones,
            EffectiveAvailability availability) {
        return new GetAvailabilityService(
                dentists, procedures, appointments, clock, zones, availability);
    }

    @Bean
    public BookAppointmentUseCase bookAppointmentUseCase(
            FindDentistUseCase dentists,
            FindProcedureUseCase procedures,
            ResolvePatientUseCase patients,
            AppointmentRepository appointments,
            ScheduleReminderUseCase scheduleReminder,
            ConsumeVerificationTokenUseCase verificationTokens,
            RecordPatientDataConsentUseCase consentRecorder,
            Clock clock,
            ClinicZonePort zones,
            EffectiveAvailability availability,
            RecordAuditEntryUseCase audit,
            ClinicPlanPort plans) {
        return new BookAppointmentService(
                dentists, procedures, patients, appointments, scheduleReminder,
                verificationTokens, consentRecorder, clock, zones, availability, audit, plans);
    }

    @Bean
    public ClinicAppointmentUsageUseCase clinicAppointmentUsageUseCase(
            AppointmentRepository appointments, Clock clock, ClinicZonePort zones) {
        return new ClinicAppointmentUsageService(appointments, clock, zones);
    }

    @Bean
    public GetReminderAppointmentUseCase getReminderAppointmentUseCase(
            AppointmentRepository appointments,
            FindPatientUseCase patients,
            FindDentistUseCase dentists,
            FindProcedureUseCase procedures,
            Clock clock,
            ClinicZonePort zones) {
        return new GetReminderAppointmentService(
                appointments, patients, dentists, procedures, clock, zones);
    }

    @Bean
    public AttachManageTokenUseCase attachManageTokenUseCase(AppointmentRepository appointments) {
        return new AttachManageTokenService(appointments);
    }

    @Bean
    public ManageAppointmentUseCase manageAppointmentUseCase(
            AppointmentRepository appointments,
            FindPatientUseCase patients,
            FindDentistUseCase dentists,
            FindProcedureUseCase procedures,
            ScheduleReminderUseCase scheduleReminder,
            CancelReminderUseCase cancelReminder,
            ManageTokenGenerator tokenGenerator,
            Clock clock,
            ClinicZonePort zones,
            EffectiveAvailability availability,
            RecordAuditEntryUseCase audit) {
        return new ManageAppointmentService(
                appointments,
                patients,
                dentists,
                procedures,
                scheduleReminder,
                cancelReminder,
                tokenGenerator,
                clock,
                zones,
                availability,
                audit);
    }

    @Bean
    public DeletePatientDataUseCase deletePatientDataUseCase(
            AppointmentRepository appointments,
            ManageTokenGenerator tokenGenerator,
            AnonymizePatientUseCase anonymizePatient,
            CancelReminderUseCase cancelReminder,
            Clock clock,
            ClinicZonePort zones,
            RecordAuditEntryUseCase audit) {
        return new DeletePatientDataService(
                appointments, tokenGenerator, anonymizePatient, cancelReminder, clock, zones, audit);
    }

    @Bean
    public PatientAppointmentsUseCase patientAppointmentsUseCase(AppointmentRepository appointments) {
        return new PatientAppointmentsService(appointments);
    }

    @Bean
    public GetAppointmentReportUseCase getAppointmentReportUseCase(AppointmentRepository appointments) {
        return new GetAppointmentReportService(appointments);
    }

    @Bean
    public AppointmentResultAssembler appointmentResultAssembler(
            FindDentistUseCase dentists,
            FindProcedureUseCase procedures,
            FindPatientUseCase patients,
            GetReminderStatusUseCase reminderStatus) {
        return new AppointmentResultAssembler(dentists, procedures, patients, reminderStatus);
    }

    @Bean
    public GetAgendaUseCase getAgendaUseCase(
            AppointmentRepository appointments,
            AppointmentResultAssembler assembler) {
        return new GetAgendaService(appointments, assembler);
    }

    @Bean
    public RescheduleStaffAppointmentUseCase rescheduleStaffAppointmentUseCase(
            AppointmentRepository appointments,
            ScheduleReminderUseCase scheduleReminder,
            AppointmentResultAssembler assembler,
            Clock clock,
            ClinicZonePort zones,
            EffectiveAvailability availability,
            RecordAuditEntryUseCase audit) {
        return new RescheduleStaffAppointmentService(
                appointments, scheduleReminder, assembler, clock, zones, availability, audit);
    }

    @Bean
    public ChangeAppointmentStatusUseCase changeAppointmentStatusUseCase(
            AppointmentRepository appointments,
            CancelReminderUseCase cancelReminder,
            AppointmentResultAssembler assembler,
            RecordAuditEntryUseCase audit) {
        return new ChangeAppointmentStatusService(appointments, cancelReminder, assembler, audit);
    }
}
