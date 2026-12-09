package co.edu.unipamplona.villadent.modules.clinics.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ProvisionClinicUseCase.ProvisionClinicCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.users.domain.model.EmailVerificationPolicy;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.SendFirstAssistantVerificationUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.ClinicMailbox;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.shared.email.EmailDeliveryException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * S5: the first auxiliary of a new clinic follows the same email verification rule as the
 * rest of the staff. It is born pending, and receives the link after the clinic commits,
 * only when a mailbox can write for the new clinic (its own, which does not exist yet, or
 * the platform account); without any mailbox it is born verified, so nobody is locked out.
 */
@ExtendWith(MockitoExtension.class)
class ProvisionClinicServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-30T15:00:00Z");
    private static final long NEW_CLINIC_ID = 9L;

    @Mock
    private PlatformClinicRepository clinics;

    @Mock
    private PasswordHasher passwordHasher;

    @Mock
    private SendFirstAssistantVerificationUseCase assistantLink;

    private ProvisionClinicService service(boolean mailboxAvailable) {
        ClinicMailbox mailbox = () -> mailboxAvailable;
        return new ProvisionClinicService(
                clinics,
                passwordHasher,
                new EmailVerificationPolicy(mailbox, Clock.fixed(NOW, ZoneOffset.UTC)),
                assistantLink,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private void theClinicIsCreated() {
        when(passwordHasher.hash("una-clave-larga")).thenReturn("hash");
        when(clinics.provision(any())).thenAnswer(invocation -> {
            PlatformClinicRepository.NewClinic requested = invocation.getArgument(0);
            return new Clinic(NEW_CLINIC_ID, new ClinicSlug(requested.slug()), requested.name(),
                    requested.shortName(), null, null, null, requested.timeZone(),
                    requested.countryCode(), true, null, requested.plan(), null);
        });
    }

    private PlatformClinicRepository.NewClinic createdClinic() {
        ArgumentCaptor<PlatformClinicRepository.NewClinic> created =
                ArgumentCaptor.forClass(PlatformClinicRepository.NewClinic.class);
        verify(clinics).provision(created.capture());
        return created.getValue();
    }

    private ProvisionClinicCommand command() {
        return new ProvisionClinicCommand(
                "nueva-clinica", "Nueva Clínica", "Nueva", "NC",
                "Auxiliar Nueva", "auxiliar@nueva.test", "una-clave-larga", 1L);
    }

    @Test
    @DisplayName("With a mailbox the first auxiliary is born pending and receives its link")
    void theFirstAssistantIsBornPendingWhenAMailboxExists() {
        theClinicIsCreated();

        ProvisionClinicUseCase.ProvisionClinicResult result = service(true).provision(command());

        User assistant = createdClinic().firstAssistant();
        assertThat(assistant.role()).isEqualTo(Role.AUXILIAR);
        assertThat(assistant.email()).isEqualTo("auxiliar@nueva.test");
        assertThat(assistant.isEmailVerified())
                .as("a mailbox can deliver the link, so the account must confirm it")
                .isFalse();
        // The link needs the account of the new clinic, which only exists after the insert.
        verify(assistantLink).sendToFirstAssistant(NEW_CLINIC_ID, "auxiliar@nueva.test");
        assertThat(result.invitationDelivered()).isTrue();
    }

    @Test
    @DisplayName("Without any mailbox the first auxiliary is born verified and nothing is sent")
    void theFirstAssistantIsBornVerifiedWithoutAnyMailbox() {
        theClinicIsCreated();

        ProvisionClinicUseCase.ProvisionClinicResult result = service(false).provision(command());

        User assistant = createdClinic().firstAssistant();
        assertThat(assistant.isEmailVerified())
                .as("without a mailbox there is no way to become verified, so nobody is locked out")
                .isTrue();
        assertThat(assistant.emailVerifiedAt()).isEqualTo(NOW);
        verify(assistantLink, never()).sendToFirstAssistant(any(), any());
        assertThat(result.invitationDelivered())
                .as("no hay ninguna invitación pendiente que el panel tenga que reenviar")
                .isTrue();
    }

    @Test
    @DisplayName("R3: un enlace que el buzón rechaza no convierte el alta en un error")
    void aRefusedInvitationDoesNotFailTheCreation() {
        theClinicIsCreated();
        doThrow(new EmailDeliveryException("No se pudo enviar el correo. Intenta de nuevo."))
                .when(assistantLink).sendToFirstAssistant(NEW_CLINIC_ID, "auxiliar@nueva.test");

        ProvisionClinicUseCase.ProvisionClinicResult result = service(true).provision(command());

        assertThat(result.clinic().id())
                .as("la clínica ya está creada: el fallo de la entrega no puede borrarla ni ocultarla")
                .isEqualTo(NEW_CLINIC_ID);
        assertThat(result.clinic().slug()).isEqualTo("nueva-clinica");
        assertThat(result.invitationDelivered())
                .as("creada, invitación pendiente de reenvío")
                .isFalse();
    }

    @Test
    @DisplayName("R4: un almacén de tokens caído tampoco pierde la clínica ya creada")
    void aTokenStoreOutageDoesNotFailTheCreation() {
        theClinicIsCreated();
        doThrow(new IllegalStateException("el almacén de tokens no responde"))
                .when(assistantLink).sendToFirstAssistant(NEW_CLINIC_ID, "auxiliar@nueva.test");

        ProvisionClinicUseCase.ProvisionClinicResult result = service(true).provision(command());

        assertThat(result.clinic().id()).isEqualTo(NEW_CLINIC_ID);
        assertThat(result.invitationDelivered()).isFalse();
    }
}
