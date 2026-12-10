package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.CredentialDecryptionException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import java.time.Clock;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class GetClinicEmailCredentialsServiceTest {

    private static final long CLINIC_ID = 2L;

    private final ClinicRepository clinics = mock(ClinicRepository.class);
    private final CredentialCipher cipher = mock(CredentialCipher.class);
    private final GetClinicEmailCredentialsService service =
            new GetClinicEmailCredentialsService(clinics, cipher, Clock.systemUTC());

    @Test
    @DisplayName("The mailbox password is decrypted for its clinic")
    void decryptsForTheClinic() {
        when(clinics.findEmailCredentials(CLINIC_ID)).thenReturn(Optional.of(stored()));
        when(cipher.decrypt(anyLong(), any())).thenReturn("clave");

        assertThat(service.forClinic(CLINIC_ID).orElseThrow().secret()).isEqualTo("clave");
    }

    @Test
    @DisplayName("CP-RNF06-01: a ciphertext of another clinic is treated as not configured, never a failure")
    void undecryptableCredentialsAreTreatedAsMissing() {
        when(clinics.findEmailCredentials(CLINIC_ID)).thenReturn(Optional.of(stored()));
        when(cipher.decrypt(anyLong(), any()))
                .thenThrow(new CredentialDecryptionException("No se pudo descifrar la credencial."));

        assertThat(service.forClinic(CLINIC_ID)).isEmpty();
    }

    private static EmailCredentials stored() {
        return new EmailCredentials("smtp.villadent.test", 587, "clinica@villadent.test",
                new byte[] {1, 2, 3}, "citas@villadent.test", "Villadent", true);
    }
}
