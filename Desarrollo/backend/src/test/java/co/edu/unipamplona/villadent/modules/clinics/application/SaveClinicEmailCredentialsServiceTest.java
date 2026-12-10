package co.edu.unipamplona.villadent.modules.clinics.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicSettingsException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicEmailCredentialsUseCase.ClinicEmailCredentialsResult;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicEmailCredentialsUseCase.SaveClinicEmailCredentialsCommand;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import java.lang.reflect.RecordComponent;
import java.util.Arrays;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * S4: the platform stores one SMTP application password per clinic. The secret is
 * encrypted before it is stored, it never travels back to the screen, and the cached
 * credentials are dropped so the next send uses the new mailbox.
 */
class SaveClinicEmailCredentialsServiceTest {

    private static final long CLINIC_ID = 7L;
    private static final long PLATFORM_USER = 42L;
    private static final String SECRET = "abcd efgh ijkl mnop";

    private final PlatformClinicRepository clinics = mock(PlatformClinicRepository.class);
    private final CredentialCipher cipher = mock(CredentialCipher.class);
    private final GetClinicEmailCredentialsUseCase cache = mock(GetClinicEmailCredentialsUseCase.class);
    private final SaveClinicEmailCredentialsService service =
            new SaveClinicEmailCredentialsService(clinics, cipher, cache);

    @BeforeEach
    void clinicExists() {
        when(clinics.findById(CLINIC_ID)).thenReturn(Optional.of(clinic()));
    }

    @Test
    @DisplayName("The application password is encrypted before it is stored and never comes back")
    void encryptsTheSecretAndNeverReturnsIt() {
        when(cipher.encrypt(anyLong(), eq(SECRET))).thenReturn(new byte[] {9, 9, 9});

        ClinicEmailCredentialsResult result = service.save(CLINIC_ID, command());

        ArgumentCaptor<EmailCredentials> stored = ArgumentCaptor.forClass(EmailCredentials.class);
        verify(clinics).saveEmailCredentials(eq(CLINIC_ID), stored.capture(), eq(PLATFORM_USER));
        assertThat(stored.getValue().encryptedSecret())
                .as("the row only ever holds the ciphertext")
                .containsExactly(9, 9, 9);
        assertThat(Arrays.stream(EmailCredentials.class.getRecordComponents())
                .map(RecordComponent::getName))
                .as("the stored record carries the ciphertext, never the plaintext secret")
                .doesNotContain("secret", "password");
        assertThat(result).isEqualTo(new ClinicEmailCredentialsResult(
                CLINIC_ID, "smtp.gmail.com", 587, "clinica@villadent.co",
                "citas@villadent.co", "Villadent", true));
        // The answer has no accessor for the secret and nothing readable in its toString.
        assertThat(Arrays.stream(ClinicEmailCredentialsResult.class.getRecordComponents())
                .map(RecordComponent::getName))
                .doesNotContain("secret", "password");
        assertThat(result.toString()).doesNotContain(SECRET);
    }

    @Test
    @DisplayName("Saving drops the cached credentials so the next send uses the new mailbox")
    void invalidatesTheCache() {
        when(cipher.encrypt(anyLong(), eq(SECRET))).thenReturn(new byte[] {9, 9, 9});

        service.save(CLINIC_ID, command());

        verify(cache).invalidate(CLINIC_ID);
    }

    @Test
    @DisplayName("A clinic that does not exist is a not found, and nothing is stored")
    void unknownClinicIsNotFound() {
        when(clinics.findById(CLINIC_ID)).thenReturn(Optional.empty());

        ClinicNotFoundException error = catchThrowableOfType(
                ClinicNotFoundException.class, () -> service.save(CLINIC_ID, command()));

        assertThat(error).hasMessage("No se encontró la clínica.");
        verify(clinics, never()).saveEmailCredentials(anyLong(), any(), any());
        verify(cache, never()).invalidate(anyLong());
    }

    @Test
    @DisplayName("A blank SMTP server is rejected with the message the screen shows")
    void blankHostIsRejected() {
        assertRejected(command(null, 587, "clinica@villadent.co", SECRET, "citas@villadent.co"),
                "El servidor SMTP es obligatorio.");
    }

    @Test
    @DisplayName("A missing SMTP port is rejected with the message the screen shows")
    void missingPortIsRejected() {
        assertRejected(command("smtp.gmail.com", null, "clinica@villadent.co", SECRET, "citas@villadent.co"),
                "El puerto SMTP es obligatorio.");
    }

    @Test
    @DisplayName("A port outside 1-65535 is rejected with the message the screen shows")
    void portOutOfRangeIsRejected() {
        assertRejected(command("smtp.gmail.com", 0, "clinica@villadent.co", SECRET, "citas@villadent.co"),
                "El puerto SMTP debe estar entre 1 y 65535.");
        assertRejected(command("smtp.gmail.com", 65536, "clinica@villadent.co", SECRET, "citas@villadent.co"),
                "El puerto SMTP debe estar entre 1 y 65535.");
    }

    @Test
    @DisplayName("A blank SMTP user is rejected with the message the screen shows")
    void blankUserIsRejected() {
        assertRejected(command("smtp.gmail.com", 587, "  ", SECRET, "citas@villadent.co"),
                "El usuario SMTP es obligatorio.");
    }

    @Test
    @DisplayName("A blank application password is rejected with the message the screen shows")
    void blankSecretIsRejected() {
        assertRejected(command("smtp.gmail.com", 587, "clinica@villadent.co", "", "citas@villadent.co"),
                "La contraseña de aplicación es obligatoria.");
        verify(cipher, never()).encrypt(anyLong(), any());
    }

    @Test
    @DisplayName("A blank sender is rejected with the message the screen shows")
    void blankSenderIsRejected() {
        assertRejected(command("smtp.gmail.com", 587, "clinica@villadent.co", SECRET, null),
                "El remitente es obligatorio.");
    }

    private void assertRejected(SaveClinicEmailCredentialsCommand command, String message) {
        InvalidClinicSettingsException error = catchThrowableOfType(
                InvalidClinicSettingsException.class, () -> service.save(CLINIC_ID, command));

        assertThat(error).hasMessage(message);
        verify(clinics, never()).saveEmailCredentials(anyLong(), any(), any());
        verify(cache, never()).invalidate(anyLong());
    }

    private static SaveClinicEmailCredentialsCommand command() {
        return command("smtp.gmail.com", 587, "clinica@villadent.co", SECRET, "citas@villadent.co");
    }

    private static SaveClinicEmailCredentialsCommand command(
            String host, Integer port, String user, String secret, String sender) {
        return new SaveClinicEmailCredentialsCommand(
                host, port, user, secret, sender, "Villadent", PLATFORM_USER);
    }

    private static Clinic clinic() {
        return new Clinic(CLINIC_ID, new ClinicSlug("villadent"), "Centro Odontológico Villadent",
                "Villadent", null, null, null, "America/Bogota", "57", true, null, co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan.PRO, null);
    }
}
