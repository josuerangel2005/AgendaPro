package co.edu.unipamplona.villadent.modules.users.infrastructure.config;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetPublicClinicProfileUseCase;
import co.edu.unipamplona.villadent.modules.users.application.EmailVerificationService;
import co.edu.unipamplona.villadent.modules.users.application.FindUserService;
import co.edu.unipamplona.villadent.modules.users.application.ListUsersService;
import co.edu.unipamplona.villadent.modules.users.application.LoginService;
import co.edu.unipamplona.villadent.modules.users.application.MfaChallengeService;
import co.edu.unipamplona.villadent.modules.users.application.MfaEnrollmentService;
import co.edu.unipamplona.villadent.modules.users.application.RegisterUserService;
import co.edu.unipamplona.villadent.modules.users.application.SetUserActiveService;
import co.edu.unipamplona.villadent.modules.users.application.UpdateUserIdentityService;
import co.edu.unipamplona.villadent.modules.users.application.UserMfaResetService;
import co.edu.unipamplona.villadent.modules.users.domain.model.EmailVerificationPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.model.MfaPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.FindUserUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ListUsersUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.LoginUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RegisterUserUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SendEmailVerificationUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SendFirstAssistantVerificationUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SetUserActiveUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UpdateUserIdentityUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.VerifyMfaLoginUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.AfterCommitExecutor;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.ClinicMailbox;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSecrets;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSender;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationTokenRepository;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationUrlProvider;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.MfaChallengeTokens;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.MfaStore;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PlatformMfaReset;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.RecoveryCodeFactory;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TokenGenerator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.TotpAuthenticator;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.modules.users.infrastructure.clinics.EffectiveMailbox;
import co.edu.unipamplona.villadent.modules.users.infrastructure.email.ClinicEmailBrandResolver;
import co.edu.unipamplona.villadent.modules.users.infrastructure.email.EmailBrands;
import co.edu.unipamplona.villadent.modules.users.infrastructure.email.FirstAssistantVerificationIssuer;
import co.edu.unipamplona.villadent.modules.users.infrastructure.email.SmtpEmailVerificationSender;
import co.edu.unipamplona.villadent.modules.users.infrastructure.security.SecureEmailVerificationSecrets;
import co.edu.unipamplona.villadent.modules.users.infrastructure.transaction.TransactionAfterCommitExecutor;
import co.edu.unipamplona.villadent.shared.email.EmailLogoLoader;
import co.edu.unipamplona.villadent.shared.email.PlatformMailbox;
import co.edu.unipamplona.villadent.shared.email.SmtpEmailClient;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class UserConfig {

    @Bean
    public LoginUseCase loginUseCase(
            UserRepository users,
            PasswordHasher passwordHasher,
            TokenGenerator tokenGenerator,
            MfaPolicy mfaPolicy,
            MfaChallengeTokens challenges,
            co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository
                    platformClinics) {
        return new LoginService(
                users, passwordHasher, tokenGenerator, mfaPolicy, challenges, platformClinics);
    }

    /**
     * Whether the second factor is mandatory, from {@code app.mfa.enforced}. It ships off
     * because the staff screen that configures the factor is built separately: with it
     * off the login answers exactly like before for every account without an active
     * factor, and a factor that is already active is asked for anyway.
     */
    @Bean
    public MfaPolicy mfaPolicy(@Value("${app.mfa.enforced:false}") boolean enforced) {
        return new MfaPolicy(enforced);
    }

    /**
     * One bean for the three self-service operations of the factor: configuring it,
     * activating it with a proven code and removing it.
     */
    @Bean
    public MfaEnrollmentService mfaEnrollmentService(
            UserRepository users,
            MfaStore store,
            TotpAuthenticator totp,
            RecoveryCodeFactory recoveryCodes,
            CredentialCipher cipher,
            Clock clock) {
        return new MfaEnrollmentService(users, store, totp, recoveryCodes, cipher, clock);
    }

    /** Second step of the login: the challenge plus a code. */
    @Bean
    public VerifyMfaLoginUseCase verifyMfaLoginUseCase(
            UserRepository users,
            MfaChallengeTokens challenges,
            MfaStore store,
            TotpAuthenticator totp,
            RecoveryCodeFactory recoveryCodes,
            CredentialCipher cipher,
            TokenGenerator tokenGenerator,
            Clock clock) {
        return new MfaChallengeService(
                users, challenges, store, totp, recoveryCodes, cipher, tokenGenerator, clock);
    }

    /**
     * Reset of somebody else's factor: the auxiliary inside their clinic and the platform
     * administrator for any clinic. One class, two driver ports.
     */
    @Bean
    public UserMfaResetService userMfaResetService(
            UserRepository users, MfaStore store, PlatformMfaReset platformReset) {
        return new UserMfaResetService(users, store, platformReset);
    }

    @Bean
    public RegisterUserUseCase registerUserUseCase(
            UserRepository users,
            PasswordHasher passwordHasher,
            EmailVerificationPolicy emailVerificationPolicy,
            SendEmailVerificationUseCase sendEmailVerificationUseCase) {
        return new RegisterUserService(
                users, passwordHasher, emailVerificationPolicy, sendEmailVerificationUseCase);
    }

    @Bean
    public EmailVerificationPolicy emailVerificationPolicy(ClinicMailbox clinicMailbox, Clock clock) {
        return new EmailVerificationPolicy(clinicMailbox, clock);
    }

    /**
     * One bean for the three email verification use cases: the account creation, the
     * resend and the public confirmation all issue and consume the same kind of token.
     */
    @Bean
    public EmailVerificationService emailVerificationService(
            UserRepository users,
            EmailVerificationTokenRepository tokens,
            EmailVerificationSecrets secrets,
            EmailVerificationSender sender,
            AfterCommitExecutor afterCommit,
            Clock clock) {
        return new EmailVerificationService(users, tokens, secrets, sender, afterCommit, clock);
    }

    @Bean
    public EmailVerificationSecrets emailVerificationSecrets() {
        return new SecureEmailVerificationSecrets();
    }

    /**
     * The confirmation link of the first auxiliary of a clinic created from the platform
     * panel: the token belongs to the new clinic, so the issuer selects it while it issues
     * the link. The clinics module only sees this use case.
     */
    @Bean
    public SendFirstAssistantVerificationUseCase sendFirstAssistantVerificationUseCase(
            UserRepository users, SendEmailVerificationUseCase sendEmailVerificationUseCase) {
        return new FirstAssistantVerificationIssuer(users, sendEmailVerificationUseCase);
    }

    // Its own name: the reminders module already owns an `afterCommitExecutor` bean.
    @Bean
    public AfterCommitExecutor emailVerificationAfterCommitExecutor() {
        return new TransactionAfterCommitExecutor();
    }

    /**
     * The mailbox each mail writes from: the active mailbox of the clinic, or the mailbox
     * of the platform when the clinic has none yet. One rule, one place.
     */
    @Bean
    public EffectiveMailbox effectiveMailbox(
            GetClinicEmailCredentialsUseCase clinicEmailCredentials,
            PlatformMailbox platformMailbox) {
        return new EffectiveMailbox(clinicEmailCredentials, platformMailbox);
    }

    /**
     * The confirmation page is part of the frontend: it receives the token in the query
     * string and calls {@code POST /api/v1/auth/verify-email}. The default points at the
     * local development frontend; every environment overrides it with
     * {@code APP_EMAIL_VERIFICATION_URL}.
     */
    @Bean
    public EmailVerificationSender emailVerificationSender(
            SmtpEmailClient smtpEmailClient,
            EffectiveMailbox effectiveMailbox,
            EmailVerificationUrlProvider verificationUrlProvider,
            EmailBrands emailBrands) {
        return new SmtpEmailVerificationSender(
                smtpEmailClient, effectiveMailbox, verificationUrlProvider, emailBrands);
    }

    /**
     * The brand of a transactional mail: the clinic of the account, or AgendaPro in black
     * and white for the platform's own accounts. {@code app.email.asset-base-url} is a
     * development shim, like {@code app.email.verification-url}: it points every clinic at
     * one host, so it never belongs in a real deployment.
     */
    @Bean
    public EmailBrands emailBrands(
            GetPublicClinicProfileUseCase publicClinicProfiles,
            EmailVerificationUrlProvider verificationUrlProvider,
            EmailLogoLoader emailLogoLoader,
            @Value("${app.email.asset-base-url:}") String assetBaseUrl) {
        return new ClinicEmailBrandResolver(
                publicClinicProfiles, verificationUrlProvider, emailLogoLoader, assetBaseUrl);
    }

    @Bean
    public ListUsersUseCase listUsersUseCase(UserRepository users) {
        return new ListUsersService(users);
    }

    @Bean
    public SetUserActiveUseCase setUserActiveUseCase(UserRepository users) {
        return new SetUserActiveService(users);
    }

    @Bean
    public FindUserUseCase findUserUseCase(UserRepository users) {
        return new FindUserService(users);
    }

    @Bean
    public UpdateUserIdentityUseCase updateUserIdentityUseCase(
            UserRepository users,
            EmailVerificationPolicy emailVerificationPolicy,
            SendEmailVerificationUseCase sendEmailVerificationUseCase) {
        return new UpdateUserIdentityService(
                users, emailVerificationPolicy, sendEmailVerificationUseCase);
    }
}
