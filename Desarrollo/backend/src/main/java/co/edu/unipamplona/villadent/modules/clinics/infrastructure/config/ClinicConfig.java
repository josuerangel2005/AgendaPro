package co.edu.unipamplona.villadent.modules.clinics.infrastructure.config;

import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.application.FindClinicBySlugService;
import co.edu.unipamplona.villadent.modules.clinics.application.AddClinicGalleryImageService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetClinicGalleryService;
import co.edu.unipamplona.villadent.modules.clinics.application.RemoveClinicGalleryImageService;
import co.edu.unipamplona.villadent.modules.clinics.application.UpdateClinicGalleryService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetClinicEmailCredentialsService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetClinicWhatsAppCredentialsService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetClinicScheduleService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetClinicSettingsService;
import co.edu.unipamplona.villadent.modules.clinics.application.ExportClinicDataService;
import co.edu.unipamplona.villadent.modules.clinics.application.ListPlatformClinicsService;
import co.edu.unipamplona.villadent.modules.clinics.application.PurgeClinicService;
import co.edu.unipamplona.villadent.modules.clinics.application.ProvisionClinicService;
import co.edu.unipamplona.villadent.modules.clinics.application.ReplaceClinicFaviconService;
import co.edu.unipamplona.villadent.modules.clinics.application.ReplaceClinicLogoService;
import co.edu.unipamplona.villadent.modules.clinics.application.SaveClinicEmailCredentialsService;
import co.edu.unipamplona.villadent.modules.clinics.application.SaveClinicWhatsAppCredentialsService;
import co.edu.unipamplona.villadent.modules.clinics.application.UpdateClinicSettingsService;
import co.edu.unipamplona.villadent.modules.clinics.application.UpdatePlatformClinicService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetPublicClinicProfileService;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.FindClinicBySlugUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.AddClinicGalleryImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicGalleryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.RemoveClinicGalleryImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicGalleryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicScheduleUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetPublicClinicProfileUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ExportClinicDataUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ListPlatformClinicsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PurgeClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ReplaceClinicFaviconUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ReplaceClinicLogoUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdatePlatformClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicFaviconStorage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryStorage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicImagePurger;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicLogoStorage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.users.domain.model.EmailVerificationPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SendFirstAssistantVerificationUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary.ClinicFaviconCloudinaryStorage;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary.ClinicGalleryCloudinaryStorage;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary.ClinicLogoCloudinaryStorage;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.security.AesGcmCredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.security.UnconfiguredCredentialCipher;
import co.edu.unipamplona.villadent.shared.cloudinary.CloudinaryClient;
import co.edu.unipamplona.villadent.shared.tenancy.ReservedHosts;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ClinicConfig {

    @Bean
    public FindClinicBySlugUseCase findClinicBySlugUseCase(ClinicRepository clinics) {
        return new FindClinicBySlugService(clinics);
    }

    @Bean
    public GetPublicClinicProfileUseCase getPublicClinicProfileUseCase(
            ClinicRepository clinics, ClinicGalleryRepository gallery) {
        return new GetPublicClinicProfileService(clinics, gallery);
    }

    @Bean
    public ClinicGalleryStorage clinicGalleryStorage(CloudinaryClient cloudinary) {
        return new ClinicGalleryCloudinaryStorage(cloudinary);
    }

    @Bean
    public GetClinicGalleryUseCase getClinicGalleryUseCase(ClinicGalleryRepository gallery) {
        return new GetClinicGalleryService(gallery);
    }

    @Bean
    public AddClinicGalleryImageUseCase addClinicGalleryImageUseCase(
            ClinicGalleryRepository gallery, ClinicGalleryStorage storage) {
        return new AddClinicGalleryImageService(gallery, storage);
    }

    @Bean
    public RemoveClinicGalleryImageUseCase removeClinicGalleryImageUseCase(
            ClinicGalleryRepository gallery) {
        return new RemoveClinicGalleryImageService(gallery);
    }

    @Bean
    public UpdateClinicGalleryUseCase updateClinicGalleryUseCase(ClinicGalleryRepository gallery) {
        return new UpdateClinicGalleryService(gallery);
    }

    @Bean
    public GetClinicScheduleUseCase getClinicScheduleUseCase(ClinicRepository clinics) {
        return new GetClinicScheduleService(clinics);
    }

    @Bean
    public GetClinicWhatsAppCredentialsUseCase getClinicWhatsAppCredentialsUseCase(
            ClinicRepository clinics, CredentialCipher cipher, Clock clock) {
        return new GetClinicWhatsAppCredentialsService(clinics, cipher, clock);
    }

    @Bean
    public GetClinicSettingsUseCase getClinicSettingsUseCase(
            GetPublicClinicProfileUseCase profiles, ClinicRepository clinics) {
        return new GetClinicSettingsService(profiles, clinics);
    }

    @Bean
    public UpdateClinicSettingsUseCase updateClinicSettingsUseCase(
            ClinicRepository clinics, GetClinicSettingsUseCase settings) {
        return new UpdateClinicSettingsService(clinics, settings);
    }

    @Bean
    public ClinicLogoStorage clinicLogoStorage(CloudinaryClient cloudinary) {
        return new ClinicLogoCloudinaryStorage(cloudinary);
    }

    @Bean
    public ReplaceClinicLogoUseCase replaceClinicLogoUseCase(
            ClinicRepository clinics, ClinicLogoStorage logoStorage) {
        return new ReplaceClinicLogoService(clinics, logoStorage);
    }

    @Bean
    public ClinicFaviconStorage clinicFaviconStorage(CloudinaryClient cloudinary) {
        return new ClinicFaviconCloudinaryStorage(cloudinary);
    }

    @Bean
    public ReplaceClinicFaviconUseCase replaceClinicFaviconUseCase(
            ClinicRepository clinics, ClinicFaviconStorage faviconStorage) {
        return new ReplaceClinicFaviconService(clinics, faviconStorage);
    }

    @Bean
    public ListPlatformClinicsUseCase listPlatformClinicsUseCase(PlatformClinicRepository clinics) {
        return new ListPlatformClinicsService(clinics);
    }

    @Bean
    public ExportClinicDataUseCase exportClinicDataUseCase(
            PlatformClinicRepository clinics, RecordAuditEntryUseCase audit) {
        return new ExportClinicDataService(clinics, audit);
    }

    @Bean
    public PurgeClinicUseCase purgeClinicUseCase(
            PlatformClinicRepository clinics, ClinicImagePurger imagePurger, Clock clock) {
        return new PurgeClinicService(clinics, imagePurger, clock);
    }

    @Bean
    public ProvisionClinicUseCase provisionClinicUseCase(
            PlatformClinicRepository clinics,
            PasswordHasher passwordHasher,
            EmailVerificationPolicy emailVerificationPolicy,
            SendFirstAssistantVerificationUseCase sendFirstAssistantVerificationUseCase,
            Clock clock) {
        return new ProvisionClinicService(
                clinics, passwordHasher, emailVerificationPolicy, sendFirstAssistantVerificationUseCase, clock);
    }

    @Bean
    public UpdatePlatformClinicUseCase updatePlatformClinicUseCase(
            PlatformClinicRepository clinics,
            @Value("${app.platform.domain:}") String platformDomain,
            @Value("${app.platform.admin-domain:}") String platformAdminDomain,
            @Value("${app.platform.reserved-hosts:}") String reservedHosts,
            RecordAuditEntryUseCase audit) {
        return new UpdatePlatformClinicService(
                clinics, platformDomain, platformAdminDomain,
                ReservedHosts.resolve(reservedHosts), audit);
    }

    @Bean
    public SaveClinicWhatsAppCredentialsUseCase saveClinicWhatsAppCredentialsUseCase(
            PlatformClinicRepository clinics,
            CredentialCipher cipher,
            GetClinicWhatsAppCredentialsUseCase cache) {
        return new SaveClinicWhatsAppCredentialsService(clinics, cipher, cache);
    }

    @Bean
    public SaveClinicEmailCredentialsUseCase saveClinicEmailCredentialsUseCase(
            PlatformClinicRepository clinics,
            CredentialCipher cipher,
            GetClinicEmailCredentialsUseCase cache) {
        return new SaveClinicEmailCredentialsService(clinics, cipher, cache);
    }

    @Bean
    public GetClinicEmailCredentialsUseCase getClinicEmailCredentialsUseCase(
            ClinicRepository clinics, CredentialCipher cipher, Clock clock) {
        return new GetClinicEmailCredentialsService(clinics, cipher, clock);
    }

    @Bean
    public CredentialCipher credentialCipher(
            @Value("${app.credentials-key:}") String credentialsKey) {
        if (credentialsKey == null || credentialsKey.isBlank()) {
            return new UnconfiguredCredentialCipher();
        }
        return new AesGcmCredentialCipher(credentialsKey);
    }
}
