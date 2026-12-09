package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Complete data export of a clinic before it is deleted (RF16). It carries every
 * business row the clinic owns, without secrets: no password hashes, no MFA
 * secrets and no token hashes are ever read into this record.
 */
public record ClinicDataExport(
        Long id,
        String slug,
        String name,
        String shortName,
        String address,
        String phone,
        String whatsapp,
        String timeZone,
        String countryCode,
        boolean active,
        Instant createdAt,
        Instant deletedAt,
        ClinicSettingsExport settings,
        List<ClinicScheduleExport> schedule,
        List<ClinicProcedureExport> procedures,
        List<ClinicDomainExport> domains,
        ClinicWhatsAppExport whatsappCredentials,
        ClinicEmailExport emailCredentials,
        List<ClinicStaffExport> staff,
        List<ClinicDentistExport> dentists,
        List<ClinicAssistantExport> assistants,
        List<ClinicPatientExport> patients,
        List<ClinicAppointmentExport> appointments,
        List<ClinicAuthorizationExport> authorizations) {

    public record ClinicSettingsExport(
            String logoUrl,
            String primaryColor,
            String accentColor,
            String siteDescription,
            String privacyPolicy,
            LocalTime reminderDayBefore,
            LocalTime reminderSameDay,
            String faviconUrl) {
    }

    public record ClinicScheduleExport(
            int dayOfWeek,
            String shiftName,
            LocalTime start,
            LocalTime end,
            boolean active) {
    }

    public record ClinicProcedureExport(
            long id,
            String name,
            int durationMinutes,
            boolean active) {
    }

    public record ClinicDomainExport(String domain, boolean verified) {
    }

    public record ClinicWhatsAppExport(
            String phoneNumberId,
            String businessNumber,
            String templateLanguage,
            boolean active) {
    }

    public record ClinicEmailExport(
            String host,
            int port,
            String user,
            String sender,
            String senderName,
            boolean active) {
    }

    public record ClinicStaffExport(
            long id,
            String name,
            String email,
            boolean active,
            Instant emailVerifiedAt,
            boolean mustChangePassword,
            boolean mfaEnabled,
            List<String> roles) {
    }

    public record ClinicDentistExport(
            long id,
            String name,
            String specialty,
            String firstName,
            String secondName,
            String firstSurname,
            String secondSurname,
            String photoUrl,
            List<String> degrees,
            String description,
            boolean active) {
    }

    public record ClinicAssistantExport(
            long id,
            String firstName,
            String secondName,
            String firstSurname,
            String secondSurname,
            String photoUrl,
            String description,
            boolean active) {
    }

    public record ClinicPatientExport(
            long id,
            String fullName,
            String phone,
            boolean active,
            Instant createdAt) {
    }

    public record ClinicAppointmentExport(
            long id,
            String code,
            long patientId,
            long dentistId,
            long procedureId,
            LocalDate date,
            LocalTime time,
            int durationMinutes,
            String status,
            String origin,
            Instant createdAt) {
    }

    public record ClinicAuthorizationExport(
            long patientId,
            long appointmentId,
            boolean whatsapp,
            String policyVersion,
            Instant grantedAt) {
    }
}
