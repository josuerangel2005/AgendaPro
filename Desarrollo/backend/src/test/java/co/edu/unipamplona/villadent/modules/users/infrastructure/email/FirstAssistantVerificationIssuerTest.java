package co.edu.unipamplona.villadent.modules.users.infrastructure.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.modules.users.domain.error.EmailAlreadyVerifiedException;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SendEmailVerificationUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * S5: the token of the first auxiliary of a new clinic is written under the tenant of that
 * clinic, because the platform panel that asked for it has no clinic in the context.
 *
 * <p>R4: the platform panel resends the invitation with the clinic it already has in the
 * creation response, so the issuer resolves the pending auxiliary by itself instead of
 * asking the caller for an account id.
 */
class FirstAssistantVerificationIssuerTest {

    private static final long NEW_CLINIC_ID = 9L;
    private static final String EMAIL = "auxiliar@nueva.test";

    @AfterEach
    void clearContext() {
        TenantContext.clear();
    }

    /** Records what the email verification use case would have issued. */
    private static final class RecordingUseCase implements SendEmailVerificationUseCase {

        private final List<String> links = new ArrayList<>();
        private final List<Long> clinicsWithLink = new ArrayList<>();

        @Override
        public void sendTo(User user) {
            links.add(user.email());
            clinicsWithLink.add(TenantContext.currentClinicId().orElse(null));
        }
    }

    @Test
    @DisplayName("The link of the first auxiliary is issued with the new clinic selected")
    void issuesTheLinkUnderTheTenantOfTheNewClinic() {
        RecordingUseCase verification = new RecordingUseCase();
        User pending = User.createPending("Auxiliar Nueva", EMAIL, "hash", Role.AUXILIAR, NEW_CLINIC_ID);
        FirstAssistantVerificationIssuer issuer =
                new FirstAssistantVerificationIssuer(userRepository(pending, null, true), verification);

        issuer.sendToFirstAssistant(NEW_CLINIC_ID, EMAIL);

        assertThat(verification.clinicsWithLink).containsExactly(NEW_CLINIC_ID);
        assertThat(TenantContext.currentClinicId())
                .as("the context of the platform panel is restored afterwards")
                .isEmpty();
    }

    @Test
    @DisplayName("An account that is not in the new clinic is a loud failure, not a silent skip")
    void failsWhenTheAssistantIsNotInTheNewClinic() {
        FirstAssistantVerificationIssuer issuer =
                new FirstAssistantVerificationIssuer(userRepository(null, null, false), new RecordingUseCase());

        assertThatThrownBy(() -> issuer.sendToFirstAssistant(NEW_CLINIC_ID, EMAIL))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining(String.valueOf(NEW_CLINIC_ID));
        assertThat(TenantContext.currentClinicId()).isEmpty();
    }

    @Test
    @DisplayName("R4: el reenvío del panel resuelve solo al auxiliar pendiente de la clínica")
    void resendsTheLinkToThePendingAssistantOfTheClinic() {
        RecordingUseCase verification = new RecordingUseCase();
        User pending = User.createPending("Auxiliar Nueva", EMAIL, "hash", Role.AUXILIAR, NEW_CLINIC_ID);
        FirstAssistantVerificationIssuer issuer =
                new FirstAssistantVerificationIssuer(userRepository(null, pending, true), verification);

        issuer.resendToPendingAssistant(NEW_CLINIC_ID);

        assertThat(verification.links).containsExactly(EMAIL);
        assertThat(verification.clinicsWithLink).containsExactly(NEW_CLINIC_ID);
        assertThat(TenantContext.currentClinicId()).isEmpty();
    }

    @Test
    @DisplayName("R4: una cuenta ya verificada responde 409 y no vuelve a escribir a nadie")
    void refusesToResendForAVerifiedAccount() {
        RecordingUseCase verification = new RecordingUseCase();
        User verified = User.createVerified(
                "Auxiliar Nueva", EMAIL, "hash", Role.AUXILIAR, NEW_CLINIC_ID, java.time.Instant.EPOCH);
        FirstAssistantVerificationIssuer issuer =
                new FirstAssistantVerificationIssuer(userRepository(null, verified, true), verification);

        assertThatThrownBy(() -> issuer.resendToPendingAssistant(NEW_CLINIC_ID))
                .isInstanceOf(EmailAlreadyVerifiedException.class);
        assertThat(verification.links).isEmpty();
    }

    @Test
    @DisplayName("R4: una clínica sin auxiliar responde 404")
    void answersNotFoundWhenTheClinicHasNoAssistant() {
        RecordingUseCase verification = new RecordingUseCase();
        FirstAssistantVerificationIssuer issuer =
                new FirstAssistantVerificationIssuer(userRepository(null, null, false), verification);

        assertThatThrownBy(() -> issuer.resendToPendingAssistant(NEW_CLINIC_ID))
                .isInstanceOf(NotFoundException.class);
        assertThat(verification.links).isEmpty();
    }

    /**
     * @param foundByEmail the account the clinic-and-email lookup answers, if any.
     * @param assistant the account the clinic holds for its auxiliary, if any.
     * @param hasAssistant whether the clinic has any auxiliary account at all.
     */
    private static UserRepository userRepository(User foundByEmail, User assistant, boolean hasAssistant) {
        boolean pending = assistant != null && !assistant.isEmailVerified();
        return new UserRepository() {
            @Override
            public Optional<User> findByEmail(String email) {
                return Optional.empty();
            }

            @Override
            public Optional<User> findByClinicAndEmail(Long clinicId, String email) {
                return foundByEmail != null && NEW_CLINIC_ID == clinicId && EMAIL.equals(email)
                        ? Optional.of(foundByEmail)
                        : Optional.empty();
            }

            @Override
            public boolean existsByClinicAndEmail(String email) {
                return false;
            }

            @Override
            public Optional<User> findById(Long id) {
                return Optional.empty();
            }

            @Override
            public Optional<User> findByIdInClinic(Long clinicId, Long userId) {
                return Optional.empty();
            }

            @Override
            public User saveInClinic(Long clinicId, User user) {
                return user;
            }

            @Override
            public Optional<User> findByClinicAndId(Long clinicId, Long id) {
                return Optional.empty();
            }

            @Override
            public Optional<User> findPendingAssistant(Long clinicId) {
                return pending && NEW_CLINIC_ID == clinicId ? Optional.of(assistant) : Optional.empty();
            }

            @Override
            public boolean existsAssistant(Long clinicId) {
                return hasAssistant && NEW_CLINIC_ID == clinicId;
            }

            @Override
            public List<User> findAll() {
                return List.of();
            }

            @Override
            public boolean existsActiveByRole(Role role) {
                return false;
            }

            @Override
            public boolean existsOtherActiveAdmin(Long userId) {
                return true;
            }

            @Override
            public User changeRoles(Long userId, Set<Role> roles) {
                throw new UnsupportedOperationException();
            }

            @Override
            public User save(User user) {
                return user;
            }

            @Override
            public void recordSuccessfulLogin(Long clinicId, Long userId, java.time.Instant at) {
            }
        };
    }
}
