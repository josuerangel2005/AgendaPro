package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicSettingsException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveClinicWhatsAppCredentialsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;

/**
 * Stores the WhatsApp credentials of a clinic from the platform screen. The token
 * is encrypted before it reaches the database and is never returned.
 */
public class SaveClinicWhatsAppCredentialsService implements SaveClinicWhatsAppCredentialsUseCase {

    private static final String DEFAULT_LANGUAGE = "es";

    private final PlatformClinicRepository clinics;
    private final CredentialCipher cipher;
    private final GetClinicWhatsAppCredentialsUseCase cache;

    public SaveClinicWhatsAppCredentialsService(
            PlatformClinicRepository clinics,
            CredentialCipher cipher,
            GetClinicWhatsAppCredentialsUseCase cache) {
        this.clinics = clinics;
        this.cipher = cipher;
        this.cache = cache;
    }

    @Override
    public ClinicWhatsAppCredentialsResult save(long clinicId, SaveClinicWhatsAppCredentialsCommand command) {
        clinics.findById(clinicId)
                .orElseThrow(ClinicNotFoundException::new);
        String phoneNumberId = requireText(
                command.phoneNumberId(), "El identificador del número de WhatsApp es obligatorio.", 40);
        if (clinics.phoneNumberIdInUse(phoneNumberId, clinicId)) {
            throw new ConflictException(
                    "WHATSAPP_PHONE_IN_USE", "Ese número de WhatsApp ya está registrado en otra clínica.");
        }
        String businessNumber = requireText(
                command.businessNumber(), "El número de negocio es obligatorio.", 20);
        String reminderTemplate = requireText(
                command.reminderTemplate(), "La plantilla de recordatorio es obligatoria.", 100);
        String language = optionalText(command.templateLanguage());
        WhatsAppCredentials credentials = new WhatsAppCredentials(
                phoneNumberId,
                businessNumber,
                cipher.encrypt(clinicId, requireToken(command.token())),
                reminderTemplate,
                optionalText(command.verificationTemplate()),
                optionalText(command.confirmationTemplate()),
                language == null ? DEFAULT_LANGUAGE : language,
                true);
        clinics.saveCredentials(clinicId, credentials, command.createdBy());
        cache.invalidate(clinicId);
        return new ClinicWhatsAppCredentialsResult(
                clinicId,
                credentials.phoneNumberId(),
                credentials.businessNumber(),
                credentials.reminderTemplate(),
                credentials.verificationTemplate(),
                credentials.confirmationTemplate(),
                credentials.language(),
                credentials.active());
    }

    private String requireToken(String token) {
        if (token == null || token.isBlank()) {
            throw new InvalidClinicSettingsException("El token de WhatsApp es obligatorio.");
        }
        return token.trim();
    }

    private String requireText(String value, String message, int maxLength) {
        if (value == null || value.isBlank() || value.trim().length() > maxLength) {
            throw new InvalidClinicSettingsException(message);
        }
        return value.trim();
    }

    private String optionalText(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
