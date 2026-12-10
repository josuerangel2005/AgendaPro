package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.CredentialDecryptionException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicWhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import java.time.Clock;
import java.time.ZoneOffset;
import java.time.ZoneId;
import java.time.Instant;
import java.time.Duration;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class GetClinicWhatsAppCredentialsServiceTest {

    private static final long CLINIC_ID = 2L;

    private final ClinicRepository clinics = mock(ClinicRepository.class);
    private final CredentialCipher cipher = mock(CredentialCipher.class);
    private final GetClinicWhatsAppCredentialsService service =
            new GetClinicWhatsAppCredentialsService(clinics, cipher, Clock.systemUTC());

    @Test
    @DisplayName("The credentials are decrypted once and cached until invalidated")
    void cachesTheDecryptedCredentials() {
        when(clinics.findWhatsAppCredentials(CLINIC_ID)).thenReturn(Optional.of(stored()));
        when(cipher.decrypt(anyLong(), eq(new byte[] {1, 2, 3}))).thenReturn("secreto");

        ClinicWhatsAppCredentials first = service.forClinic(CLINIC_ID).orElseThrow();
        ClinicWhatsAppCredentials second = service.forClinic(CLINIC_ID).orElseThrow();

        assertThat(first.token()).isEqualTo("secreto");
        assertThat(second).isSameAs(first);
        verify(clinics, times(1)).findWhatsAppCredentials(CLINIC_ID);

        service.invalidate(CLINIC_ID);
        service.forClinic(CLINIC_ID);

        verify(clinics, times(2)).findWhatsAppCredentials(CLINIC_ID);
    }

    @Test
    @DisplayName("CP-RNF06-01: a ciphertext of another clinic is treated as not configured, never a failure")
    void undecryptableCredentialsAreTreatedAsMissing() {
        when(clinics.findWhatsAppCredentials(CLINIC_ID)).thenReturn(Optional.of(stored()));
        when(cipher.decrypt(anyLong(), eq(new byte[] {1, 2, 3})))
                .thenThrow(new CredentialDecryptionException("No se pudo descifrar la credencial."));

        assertThat(service.forClinic(CLINIC_ID)).isEmpty();
    }

    @Test
    @DisplayName("A clinic without credentials yields nothing")
    void emptyWhenNoRow() {
        when(clinics.findWhatsAppCredentials(CLINIC_ID)).thenReturn(Optional.empty());

        assertThat(service.forClinic(CLINIC_ID)).isEmpty();
        assertThat(service.forClinic(null)).isEmpty();
    }

    private static WhatsAppCredentials stored() {
        return new WhatsAppCredentials(
                "109900000000001", "573001234567", new byte[] {1, 2, 3},
                "recordatorio", "verificacion", null, "es", true);
    }

    @Test
    @DisplayName("CP-RF14-10: a cached credential expires, so another replica cannot serve a stale token")
    void cacheExpiresAfterItsTtl() {
        MutableClock clock = new MutableClock();
        GetClinicWhatsAppCredentialsService expiring =
                new GetClinicWhatsAppCredentialsService(clinics, cipher, clock);
        when(clinics.findWhatsAppCredentials(CLINIC_ID)).thenReturn(Optional.of(stored()));
        when(cipher.decrypt(anyLong(), eq(new byte[] {1, 2, 3}))).thenReturn("secreto");

        assertThat(expiring.forClinic(CLINIC_ID)).isPresent();
        assertThat(expiring.forClinic(CLINIC_ID)).isPresent();
        verify(clinics, times(1)).findWhatsAppCredentials(CLINIC_ID);

        // A save served by another instance never reached this cache: the TTL bounds
        // how long this one can keep serving the copy it already had.
        clock.advance(GetClinicWhatsAppCredentialsService.CACHE_TTL.plusSeconds(1));
        assertThat(expiring.forClinic(CLINIC_ID)).isPresent();

        verify(clinics, times(2)).findWhatsAppCredentials(CLINIC_ID);
    }

    @Test
    @DisplayName("CP-RF14-10: a row the platform turned off is never decrypted nor cached")
    void inactiveCredentialsAreIgnored() {
        when(clinics.findWhatsAppCredentials(CLINIC_ID))
                .thenReturn(Optional.of(new WhatsAppCredentials(
                        "109900000000001", "573000000000", new byte[] {1, 2, 3},
                        "recordatorio", null, null, "es", false)));

        assertThat(service.forClinic(CLINIC_ID)).isEmpty();
        verify(cipher, never()).decrypt(anyLong(), any());
    }

    /** A clock the test moves forward, so expiry is proven without waiting. */
    private static final class MutableClock extends Clock {

        private Instant now = Instant.parse("2026-11-29T10:00:00Z");

        void advance(Duration amount) {
            now = now.plus(amount);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }
}
