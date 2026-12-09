package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSettings;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ReminderTimes;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import java.util.List;
import java.util.Optional;

public interface ClinicRepository {

    Optional<Clinic> findBySlug(String slug);

    Optional<Clinic> findByDomain(String domain);

    List<String> findVerifiedDomains();

    /** True when the domain belongs to a clinic, whether verified, unverified or inactive. */
    boolean isRegisteredDomain(String domain);

    Optional<Clinic> findById(Long id);

    /**
     * Locks the clinic row until the current transaction ends (RF19): concurrent plan
     * limits read the same counter after this call, so only one of them can pass.
     */
    void lockForUpdate(Long clinicId);

    /** Every active clinic, for background work that must run per clinic. */
    List<Clinic> findAllActive();

    ClinicSchedule findSchedule(Long clinicId);

    ClinicBranding findBranding(Long clinicId);

    String findPrivacyPolicy(Long clinicId);

    /** Configured reminder times, or the platform defaults when the clinic has none. */
    ReminderTimes findReminderTimes(Long clinicId);

    /** First verified domain of the clinic, used as its primary public host. */
    Optional<String> findPrimaryDomain(Long clinicId);

    /** Encrypted WhatsApp credentials of the clinic, when it has a row. */
    Optional<WhatsAppCredentials> findWhatsAppCredentials(Long clinicId);

    /** Encrypted SMTP mailbox of the clinic, when it has a row. */
    Optional<EmailCredentials> findEmailCredentials(Long clinicId);

    /** Replaces the public profile, the schedule and the reminder times of the clinic. */
    void saveSettings(Long clinicId, ClinicSettings settings);

    /**
     * Writes only the logo of the clinic. Deliberately narrow: {@link #saveSettings}
     * replaces every column of the configuration, so a partial settings object
     * would erase the schedule, the reminder times and the privacy policy.
     */
    void saveLogoUrl(Long clinicId, String logoUrl);

    /**
     * Writes only the favicon of the clinic. Just as narrow as {@link #saveLogoUrl}: the
     * favicon has its own upload endpoint and never travels in the settings payload.
     */
    void saveFaviconUrl(Long clinicId, String faviconUrl);

    /** Inserts or replaces the WhatsApp credentials of the clinic. */
    void saveWhatsAppCredentials(Long clinicId, WhatsAppCredentials credentials);

    /** Inserts or replaces the SMTP mailbox of the clinic. */
    void saveEmailCredentials(Long clinicId, EmailCredentials credentials);
}
