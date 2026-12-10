package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ReminderTimes;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ClinicDataExport;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ClinicMetrics;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Platform administration. Every method runs outside row level security, through
 * the platform pool: a platform session has no clinic, so the clinic pool would
 * see (and write) nothing.
 */
public interface PlatformClinicRepository {

    List<Clinic> findAll();

    java.util.Optional<Clinic> findById(long clinicId);

    boolean existsBySlug(String slug);

    /**
     * Whether the clinic is a public signup still waiting for the confirmation of its
     * administrator: inactive, without {@code confirmada_en} and not a tombstone.
     */
    boolean isPendingSignup(long clinicId);

    /** The current verified domain of the clinic; a released claim never counts. */
    Optional<String> findVerifiedDomain(long clinicId);

    /**
     * Current owner of a domain, verified or not. Empty when no clinic holds it now,
     * which includes a domain whose claim was released: its history stays, but it no
     * longer blocks a new claim.
     */
    Optional<Long> findDomainOwner(String domain);

    boolean phoneNumberIdInUse(String phoneNumberId, long exceptClinicId);

    /** Creates the clinic, its settings, its schedule and its first account atomically. */
    Clinic provision(NewClinic clinic);

    void setActive(long clinicId, boolean active);

    /**
     * Stores the subscription plan of the clinic (RF19, S4). {@code expiresOn} is the
     * expiry of a Pro plan, or {@code null} for no expiry and for Gratis.
     */
    void setPlan(long clinicId, ClinicPlan plan, LocalDate expiresOn);

    /**
     * Marks the previous domains unverified and claims the new one. A domain that was
     * released before is claimed unverified: it needs a fresh verification before it
     * serves traffic again. Throws {@code CLINIC_DOMAIN_TAKEN} when another clinic's
     * current claim wins the race.
     */
    void setCustomDomain(long clinicId, String domain);

    /**
     * Releases the claim the clinic holds today, keeping the row as history. Returns
     * false when the clinic no longer holds the domain, so a stale release changes
     * nothing.
     */
    boolean releaseDomain(long clinicId, String domain, long releasedBy);

    void saveCredentials(long clinicId, WhatsAppCredentials credentials, Long createdBy);

    /**
     * Inserts or replaces the SMTP mailbox of the clinic. There is no uniqueness check to
     * make: two clinics may share provider, host and user, so the clinic is the only key.
     */
    void saveEmailCredentials(long clinicId, EmailCredentials credentials, Long createdBy);


    /** The 29 tables that hold clinic-scoped rows, including the {@code clinicas} tombstone. */
    Set<String> CLINIC_SCOPED_TABLES = Set.of(
            "clinicas",
            "dominios_clinica",
            "horarios_clinica",
            "configuracion_clinica",
            "credenciales_whatsapp",
            "credenciales_correo",
            "usuarios",
            "odontologos",
            "horarios_odontologo",
            "procedimientos",
            "procedimiento_odontologos",
            "pacientes",
            "citas",
            "recordatorios",
            "reportes_generados",
            "codigos_verificacion",
            "tokens_verificacion",
            "tokens_verificacion_correo",
            "codigos_recuperacion_mfa",
            "auxiliares",
            "tokens_restablecimiento_password",
            "tokens_registro_clinica",
            "intenciones_embedded_signup",
            "imagenes_clinica",
            "codigos_cambio_password",
            "autorizaciones_datos_personales",
            "auditoria_clinica",
            "sitio_clinica",
            "sitio_clinica_version");

    /** Complete export of one clinic; never includes password hashes, MFA secrets or tokens. */
    ClinicDataExport exportClinicData(long clinicId);

    /**
     * Public ids of the Cloudinary assets that belong to one clinic, read before
     * {@link #purgeClinic(long, Instant)} removes their rows.
     */
    ClinicImageAssets findImageAssets(long clinicId);

    /**
     * RNF08, S5: usage counters of one clinic. The month range is already resolved in the
     * clinic's time zone by the use case, and {@code windowStart} is the inclusive lower
     * bound of the 30-day reminder window.
     */
    ClinicMetrics findMetrics(
            long clinicId, LocalDate monthStart, LocalDate monthEnd, Instant windowStart);

    /**
     * Deletes every clinic-scoped row of a suspended clinic and leaves a tombstone,
     * inside one transaction of the platform pool. External image removal happens
     * after the commit, so a Cloudinary failure never rolls these rows back.
     */
    void purgeClinic(long clinicId, Instant deletedAt);

    /**
     * RF18: ids of the public signups that are still unconfirmed and were registered before
     * {@code cutoff}. A tombstone and an already confirmed clinic are never listed.
     */
    List<Long> findExpiredPendingSignupIds(Instant cutoff);

    /**
     * RF18: hard deletes an expired, still unconfirmed public signup and every row it
     * created, inside one transaction of the platform pool. Unlike
     * {@link #purgeClinic(long, Instant)} it removes the {@code clinicas} row itself instead
     * of leaving a tombstone, so both the slug and the administrator email become available
     * again. Returns {@code false} and deletes nothing when the clinic disappeared or was
     * confirmed after it was selected.
     */
    boolean purgePendingSignup(long clinicId);

    record ClinicImageAssets(
            List<String> galleryPublicIds,
            List<String> assistantPublicIds,
            List<String> dentistPublicIds) {
    }

    /**
     * One new clinic.
     *
     * <p>{@code confirmedAt} is the moment the clinic becomes active and public; a
     * {@code null} value creates a public signup that stays inactive until its
     * administrator confirms the address. {@code firstRoles} is the role set of the first
     * account.
     */
    record NewClinic(
            String slug,
            String name,
            String shortName,
            String timeZone,
            String countryCode,
            String appointmentPrefix,
            ClinicSchedule schedule,
            ReminderTimes reminderTimes,
            User firstAssistant,
            Long createdBy,
            Instant confirmedAt,
            Set<Role> firstRoles,
            ClinicPlan plan) {
    }
}
