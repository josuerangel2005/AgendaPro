package co.edu.unipamplona.villadent.modules.clinics.infrastructure.config;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ClinicAppointmentUsageUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.application.ChangeClinicPlanService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetClinicMetricsService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetClinicPlanService;
import co.edu.unipamplona.villadent.modules.clinics.application.FindClinicBySlugService;
import co.edu.unipamplona.villadent.modules.clinics.application.ConfirmClinicSignupService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetOnboardingChecklistService;
import co.edu.unipamplona.villadent.modules.clinics.application.ResendClinicSignupService;
import co.edu.unipamplona.villadent.modules.clinics.application.SignupClinicService;
import co.edu.unipamplona.villadent.modules.clinics.application.SlugAvailabilityService;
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
import co.edu.unipamplona.villadent.modules.clinics.application.PurgeExpiredSignupService;
import co.edu.unipamplona.villadent.modules.clinics.application.ProvisionClinicService;
import co.edu.unipamplona.villadent.modules.clinics.application.ReplaceClinicFaviconService;
import co.edu.unipamplona.villadent.modules.clinics.application.ReplaceClinicLogoService;
import co.edu.unipamplona.villadent.modules.clinics.application.SaveClinicEmailCredentialsService;
import co.edu.unipamplona.villadent.modules.clinics.application.SaveClinicWhatsAppCredentialsService;
import co.edu.unipamplona.villadent.modules.clinics.application.UpdateClinicSettingsService;
import co.edu.unipamplona.villadent.modules.clinics.application.UpdatePlatformClinicService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetPublicClinicProfileService;
import co.edu.unipamplona.villadent.modules.clinics.application.DiscardSiteDraftService;
import co.edu.unipamplona.villadent.modules.clinics.application.GetSiteService;
import co.edu.unipamplona.villadent.modules.clinics.application.ListSiteVersionsService;
import co.edu.unipamplona.villadent.modules.clinics.application.PublishSiteService;
import co.edu.unipamplona.villadent.modules.clinics.application.RestoreSiteVersionService;
import co.edu.unipamplona.villadent.modules.clinics.application.SaveSiteDraftService;
import co.edu.unipamplona.villadent.modules.clinics.application.UploadSiteImageService;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.DiscardSiteDraftUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetSiteUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ListSiteVersionsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PublishSiteUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.RestoreSiteVersionUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveSiteDraftUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UploadSiteImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteImageStorage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteVersionRepository;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary.SiteImageCloudinaryStorage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ChangeClinicPlanUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicMetricsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicPlanUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.FindClinicBySlugUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.CheckSlugAvailabilityUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ConfirmClinicSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetOnboardingChecklistUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ResendClinicSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SignupClinicUseCase;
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
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PurgeExpiredSignupUseCase;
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
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupSender;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.OnboardingChecklistRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformTransaction;
import co.edu.unipamplona.villadent.modules.users.domain.model.EmailVerificationPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SendFirstAssistantVerificationUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ClinicDentistUsageUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSecrets;
import co.edu.unipamplona.villadent.modules.users.infrastructure.clinics.EffectiveMailbox;
import co.edu.unipamplona.villadent.modules.users.infrastructure.email.SmtpClinicSignupSender;
import co.edu.unipamplona.villadent.shared.email.SmtpEmailClient;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary.ClinicFaviconCloudinaryStorage;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary.ClinicGalleryCloudinaryStorage;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.cloudinary.ClinicLogoCloudinaryStorage;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.security.AesGcmCredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.security.UnconfiguredCredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.transaction.PlatformTransactionAdapter;
import co.edu.unipamplona.villadent.shared.cloudinary.CloudinaryClient;
import co.edu.unipamplona.villadent.shared.tenancy.ReservedHosts;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.time.Clock;
import java.time.Duration;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Configuration
public class ClinicConfig {

    @Bean
    public FindClinicBySlugUseCase findClinicBySlugUseCase(
            ClinicRepository clinics, PlatformClinicRepository platformClinics) {
        return new FindClinicBySlugService(clinics, platformClinics);
    }

    @Bean
    public GetPublicClinicProfileUseCase getPublicClinicProfileUseCase(
            ClinicRepository clinics, ClinicGalleryRepository gallery, SiteRepository sites) {
        return new GetPublicClinicProfileService(clinics, gallery, sites);
    }

    @Bean
    public SiteImageStorage siteImageStorage(CloudinaryClient cloudinary) {
        return new SiteImageCloudinaryStorage(cloudinary);
    }

    @Bean
    public GetSiteUseCase getSiteUseCase(SiteRepository sites) {
        return new GetSiteService(sites);
    }

    @Bean
    public SaveSiteDraftUseCase saveSiteDraftUseCase(
            SiteRepository sites, CloudinaryClient cloudinary) {
        return new SaveSiteDraftService(sites, cloudinary.cloudName());
    }

    @Bean
    public PublishSiteUseCase publishSiteUseCase(
            SiteRepository sites,
            SiteVersionRepository versions,
            RecordAuditEntryUseCase audit) {
        return new PublishSiteService(sites, versions, audit);
    }

    @Bean
    public ListSiteVersionsUseCase listSiteVersionsUseCase(SiteVersionRepository versions) {
        return new ListSiteVersionsService(versions);
    }

    @Bean
    public RestoreSiteVersionUseCase restoreSiteVersionUseCase(
            SiteRepository sites, SiteVersionRepository versions) {
        return new RestoreSiteVersionService(sites, versions);
    }

    @Bean
    public DiscardSiteDraftUseCase discardSiteDraftUseCase(SiteRepository sites) {
        return new DiscardSiteDraftService(sites);
    }

    @Bean
    public UploadSiteImageUseCase uploadSiteImageUseCase(SiteImageStorage storage) {
        return new UploadSiteImageService(storage);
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
    public GetClinicMetricsUseCase getClinicMetricsUseCase(
            PlatformClinicRepository clinics, Clock clock) {
        return new GetClinicMetricsService(clinics, clock);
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
    public PurgeExpiredSignupUseCase purgeExpiredSignupUseCase(
            PlatformClinicRepository clinics,
            Clock clock,
            @Value("${app.signup.expiry.retention:P7D}") Duration retention) {
        return new PurgeExpiredSignupService(clinics, clock, retention);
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
    public ChangeClinicPlanUseCase changeClinicPlanUseCase(
            PlatformClinicRepository clinics, RecordAuditEntryUseCase audit) {
        return new ChangeClinicPlanService(clinics, audit);
    }

    @Bean
    public GetClinicPlanUseCase getClinicPlanUseCase(
            ClinicRepository clinics,
            ClinicAppointmentUsageUseCase appointmentUsage,
            ClinicDentistUsageUseCase dentistUsage,
            Clock clock,
            @Value("${app.platform.contact-email:}") String contactEmail) {
        return new GetClinicPlanService(
                clinics, appointmentUsage, dentistUsage, clock,
                TenantContext::requireClinicId, contactEmail);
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
    public PlatformTransaction platformTransaction(
            @Qualifier("platformDataSource") DataSource platformDataSource) {
        // Signup and its confirmation write the clinic, its admin and the token on the
        // platform pool (BYPASSRLS), so their atomicity is a platform-pool transaction.
        // The template is built here, not exposed as a bean, so Spring Boot keeps its
        // auto-configured TransactionTemplate over the primary (tenant) transaction manager.
        TransactionTemplate transactions =
                new TransactionTemplate(new DataSourceTransactionManager(platformDataSource));
        return new PlatformTransactionAdapter(transactions);
    }

    @Bean
    public SignupClinicUseCase signupClinicUseCase(
            ProvisionClinicUseCase provision,
            ClinicSignupRepository signups,
            EmailVerificationSecrets secrets,
            ClinicSignupSender signupSender,
            co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.AfterCommitExecutor
                    afterCommit,
            Clock clock,
            PlatformTransaction platformTransaction) {
        return new SignupClinicService(
                provision, signups, secrets, signupSender, afterCommit, clock, platformTransaction);
    }

    @Bean
    public ConfirmClinicSignupUseCase confirmClinicSignupUseCase(
            ClinicSignupRepository signups,
            EmailVerificationSecrets secrets,
            Clock clock,
            PlatformTransaction platformTransaction) {
        return new ConfirmClinicSignupService(signups, secrets, clock, platformTransaction);
    }

    @Bean
    public ResendClinicSignupUseCase resendClinicSignupUseCase(
            ClinicSignupRepository signups,
            EmailVerificationSecrets secrets,
            ClinicSignupSender signupSender,
            co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.AfterCommitExecutor
                    afterCommit,
            Clock clock) {
        return new ResendClinicSignupService(signups, secrets, signupSender, afterCommit, clock);
    }

    @Bean
    public CheckSlugAvailabilityUseCase checkSlugAvailabilityUseCase(
            ClinicSignupRepository signups) {
        return new SlugAvailabilityService(signups);
    }

    @Bean
    public GetOnboardingChecklistUseCase getOnboardingChecklistUseCase(
            OnboardingChecklistRepository checklist) {
        return new GetOnboardingChecklistService(checklist);
    }

    @Bean
    public ClinicSignupSender clinicSignupSender(
            SmtpEmailClient client,
            EffectiveMailbox mailboxes,
            @Value("${app.email.signup-url:http://localhost:4200/registro/confirmar}")
                    String signupUrl) {
        return new SmtpClinicSignupSender(client, mailboxes, signupUrl);
    }

    @Bean
    public CredentialCipher credentialCipher(
            @Value("${app.credentials-key:}") String credentialsKey,
            @Value("${app.credentials-key-previous:}") String previousKey) {
        if (credentialsKey == null || credentialsKey.isBlank()) {
            return new UnconfiguredCredentialCipher();
        }
        return new AesGcmCredentialCipher(credentialsKey, previousKey);
    }
}
