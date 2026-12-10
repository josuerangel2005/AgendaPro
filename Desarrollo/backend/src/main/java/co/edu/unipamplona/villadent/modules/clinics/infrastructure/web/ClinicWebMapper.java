package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicDaySchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicShift;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ReminderTimes;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PlatformClinicSummary;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ChangeClinicPlanUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdatePlatformClinicUseCase;
import java.util.List;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetPublicClinicProfileUseCase.PublicClinicProfile;
import co.edu.unipamplona.villadent.shared.config.CentralMapperConfig;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(config = CentralMapperConfig.class)
public interface ClinicWebMapper {

    DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");

    @Mapping(target = "slug", source = "clinic.slug")
    @Mapping(target = "name", source = "clinic.name")
    @Mapping(target = "shortName", source = "clinic.shortName")
    @Mapping(target = "address", source = "clinic.address")
    @Mapping(target = "phone", source = "clinic.phone")
    @Mapping(target = "whatsapp", source = "clinic.whatsapp")
    @Mapping(target = "timeZone", source = "clinic.timeZone")
    @Mapping(target = "countryCode", source = "clinic.countryCode")
    @Mapping(target = "schedule", source = "schedule.days")
    @Mapping(target = "branding", source = "branding")
    @Mapping(target = "gallery", source = "gallery")
    @Mapping(target = "privacyPolicy", source = "privacyPolicy")
    @Mapping(target = "site", source = "site")
    PublicClinicResponse toResponse(PublicClinicProfile profile);

    GalleryImageResponse toGalleryResponse(ClinicGalleryImage image);

    ScheduleDayResponse toDayResponse(ClinicDaySchedule day);

    ShiftResponse toShiftResponse(ClinicShift shift);

    BrandingResponse toBrandingResponse(ClinicBranding branding);

    default ClinicSettingsResponse toSettingsResponse(GetClinicSettingsUseCase.ClinicSettingsView view) {
        PublicClinicResponse profile = toResponse(view.profile());
        return new ClinicSettingsResponse(
                profile.slug(), profile.name(), profile.shortName(), profile.address(),
                profile.phone(), profile.whatsapp(), profile.timeZone(), profile.countryCode(),
                profile.schedule(), profile.branding(), profile.gallery(), profile.privacyPolicy(),
                toReminderTimes(view.reminderTimes()));
    }

    default ReminderTimesResponse toReminderTimes(ReminderTimes times) {
        if (times == null) {
            return null;
        }
        return new ReminderTimesResponse(format(times.dayBefore()), format(times.sameDay()));
    }

    default UpdateClinicSettingsUseCase.UpdateClinicSettingsCommand toCommand(
            UpdateClinicSettingsRequest request) {
        List<UpdateClinicSettingsUseCase.DayCommand> schedule = request.schedule() == null
                ? List.of()
                : request.schedule().stream().map(this::toDayCommand).toList();
        return new UpdateClinicSettingsUseCase.UpdateClinicSettingsCommand(
                request.name(),
                request.shortName(),
                request.address(),
                request.phone(),
                request.whatsapp(),
                request.timeZone(),
                request.countryCode(),
                schedule,
                toBrandingCommand(request.branding()),
                request.privacyPolicy(),
                toTimeCommand(request.reminderTimes()));
    }

    default UpdateClinicSettingsUseCase.DayCommand toDayCommand(
            UpdateClinicSettingsRequest.ScheduleDayRequest day) {
        if (day == null) {
            return null;
        }
        List<UpdateClinicSettingsUseCase.ShiftCommand> shifts = day.shifts() == null
                ? List.of()
                : day.shifts().stream()
                        .map(this::toShiftCommand)
                        .toList();
        return new UpdateClinicSettingsUseCase.DayCommand(day.dayOfWeek(), shifts);
    }

    default UpdateClinicSettingsUseCase.ShiftCommand toShiftCommand(
            UpdateClinicSettingsRequest.ShiftRequest shift) {
        if (shift == null) {
            return null;
        }
        return new UpdateClinicSettingsUseCase.ShiftCommand(
                shift.name(), shift.start(), shift.end());
    }

    default UpdateClinicSettingsUseCase.BrandingCommand toBrandingCommand(
            UpdateClinicSettingsRequest.BrandingRequest branding) {
        if (branding == null) {
            return null;
        }
        return new UpdateClinicSettingsUseCase.BrandingCommand(
                branding.logoUrl(),
                branding.primaryColor(), branding.accentColor(), branding.siteDescription());
    }

    default UpdateClinicSettingsUseCase.TimeCommand toTimeCommand(
            UpdateClinicSettingsRequest.ReminderTimesRequest times) {
        if (times == null) {
            return null;
        }
        return new UpdateClinicSettingsUseCase.TimeCommand(times.dayBefore(), times.sameDay());
    }

    default ProvisionClinicUseCase.ProvisionClinicCommand toProvisionCommand(
            CreateClinicRequest request, Long createdBy) {
        return new ProvisionClinicUseCase.ProvisionClinicCommand(
                request.slug(),
                request.name(),
                request.shortName(),
                request.appointmentPrefix(),
                request.firstAssistant().name(),
                request.firstAssistant().email(),
                request.firstAssistant().password(),
                createdBy);
    }

    default UpdatePlatformClinicUseCase.UpdatePlatformClinicCommand toUpdateCommand(
            UpdatePlatformClinicRequest request) {
        return new UpdatePlatformClinicUseCase.UpdatePlatformClinicCommand(
                request.active(), request.customDomain());
    }

    default SaveClinicWhatsAppCredentialsUseCase.SaveClinicWhatsAppCredentialsCommand toWhatsAppCommand(
            ClinicWhatsAppRequest request, Long createdBy) {
        return new SaveClinicWhatsAppCredentialsUseCase.SaveClinicWhatsAppCredentialsCommand(
                request.phoneNumberId(),
                request.businessNumber(),
                request.token(),
                request.reminderTemplate(),
                request.verificationTemplate(),
                request.confirmationTemplate(),
                request.templateLanguage(),
                createdBy);
    }

    default PlatformClinicResponse toPlatformResponse(PlatformClinicSummary summary) {
        return new PlatformClinicResponse(
                summary.id(), summary.slug(), summary.name(), summary.shortName(),
                summary.timeZone(), summary.countryCode(), summary.active(), summary.customDomain(),
                true, summary.deletedAt(), summary.plan(), summary.planExpiresOn());
    }

    /**
     * The creation answer: the same clinic, plus whether its invitation actually left. The
     * panel reads that flag to decide if it must resend the link for the clinic it just got.
     */
    default PlatformClinicResponse toPlatformResponse(
            ProvisionClinicUseCase.ProvisionClinicResult result) {
        PlatformClinicResponse created = toPlatformResponse(result.clinic());
        return new PlatformClinicResponse(
                created.id(), created.slug(), created.name(), created.shortName(),
                created.timeZone(), created.countryCode(), created.active(), created.customDomain(),
                result.invitationDelivered(), created.deletedAt(),
                created.plan(), created.planExpiresOn());
    }

    default ChangeClinicPlanUseCase.ChangeClinicPlanCommand toChangePlanCommand(
            UpdateClinicPlanRequest request) {
        return new ChangeClinicPlanUseCase.ChangeClinicPlanCommand(
                request.plan(), request.expiresOn());
    }

    default ClinicWhatsAppResponse toWhatsAppResponse(
            SaveClinicWhatsAppCredentialsUseCase.ClinicWhatsAppCredentialsResult result) {
        return new ClinicWhatsAppResponse(
                result.clinicId(), result.phoneNumberId(), result.businessNumber(),
                result.reminderTemplate(), result.verificationTemplate(),
                result.confirmationTemplate(),
                result.templateLanguage(), result.active());
    }

    default SaveClinicEmailCredentialsUseCase.SaveClinicEmailCredentialsCommand toEmailCommand(
            ClinicEmailRequest request, Long createdBy) {
        return new SaveClinicEmailCredentialsUseCase.SaveClinicEmailCredentialsCommand(
                request.host(), request.port(), request.user(), request.secret(),
                request.sender(), request.senderName(), createdBy);
    }

    default ClinicEmailResponse toEmailResponse(
            SaveClinicEmailCredentialsUseCase.ClinicEmailCredentialsResult result) {
        return new ClinicEmailResponse(
                result.clinicId(), result.host(), result.port(), result.user(),
                result.sender(), result.senderName(), result.active());
    }

    default String toSlug(ClinicSlug slug) {
        return slug == null ? null : slug.value();
    }

    default String format(LocalTime time) {
        return time == null ? null : time.format(TIME_FORMAT);
    }
}
