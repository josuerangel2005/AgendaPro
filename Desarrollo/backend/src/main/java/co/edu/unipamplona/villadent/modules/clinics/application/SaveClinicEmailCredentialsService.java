package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicSettingsException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicEmailCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;

/**
 * Stores the SMTP mailbox of a clinic from the platform screen. What is stored is an
 * application password — never the password of the person who owns the account — and
 * it is encrypted before it reaches the database.
 *
 * <p>Unlike the WhatsApp credentials there is no unique value to guard: two clinics
 * may share the same provider, the same host and even the same SMTP user, so the only
 * key is the clinic itself.
 */
public class SaveClinicEmailCredentialsService implements SaveClinicEmailCredentialsUseCase {

    private final PlatformClinicRepository clinics;
    private final CredentialCipher cipher;
    private final GetClinicEmailCredentialsUseCase cache;

    public SaveClinicEmailCredentialsService(
            PlatformClinicRepository clinics,
            CredentialCipher cipher,
            GetClinicEmailCredentialsUseCase cache) {
        this.clinics = clinics;
        this.cipher = cipher;
        this.cache = cache;
    }

    @Override
    public ClinicEmailCredentialsResult save(long clinicId, SaveClinicEmailCredentialsCommand command) {
        clinics.findById(clinicId)
                .orElseThrow(ClinicNotFoundException::new);
        String host = requireText(command.host(), "El servidor SMTP es obligatorio.", 255);
        int port = requirePort(command.port());
        String user = requireText(command.user(), "El usuario SMTP es obligatorio.", 255);
        String secret = requireSecret(command.secret());
        String sender = requireText(command.sender(), "El remitente es obligatorio.", 255);
        String senderName = optionalText(command.senderName(), 120,
                "El nombre del remitente no puede superar 120 caracteres.");
        EmailCredentials credentials = new EmailCredentials(
                host, port, user, cipher.encrypt(clinicId, secret), sender, senderName, true);
        clinics.saveEmailCredentials(clinicId, credentials, command.createdBy());
        cache.invalidate(clinicId);
        return new ClinicEmailCredentialsResult(
                clinicId,
                credentials.host(),
                credentials.port(),
                credentials.user(),
                credentials.sender(),
                credentials.senderName(),
                credentials.active());
    }

    private int requirePort(Integer port) {
        if (port == null) {
            throw new InvalidClinicSettingsException("El puerto SMTP es obligatorio.");
        }
        if (port < 1 || port > 65535) {
            throw new InvalidClinicSettingsException("El puerto SMTP debe estar entre 1 y 65535.");
        }
        return port;
    }

    private String requireSecret(String secret) {
        if (secret == null || secret.isBlank()) {
            throw new InvalidClinicSettingsException("La contraseña de aplicación es obligatoria.");
        }
        // An application password is often shown in groups of four; the spaces are part
        // of what the provider prints, so only the ends are trimmed.
        return secret.trim();
    }

    /** Same shape as the WhatsApp mold: one message per field, blank or oversized. */
    private String requireText(String value, String message, int maxLength) {
        if (value == null || value.isBlank() || value.trim().length() > maxLength) {
            throw new InvalidClinicSettingsException(message);
        }
        return value.trim();
    }

    private String optionalText(String value, int maxLength, String message) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new InvalidClinicSettingsException(message);
        }
        return trimmed;
    }
}
