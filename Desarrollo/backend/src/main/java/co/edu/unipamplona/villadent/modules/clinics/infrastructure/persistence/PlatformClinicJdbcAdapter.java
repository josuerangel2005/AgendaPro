package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicDaySchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicShift;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ClinicDataExport;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ClinicMetrics;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;

/**
 * Platform administration over the platform pool, which bypasses row level
 * security. Every write runs inside one transaction of that pool, so a clinic is
 * never left half provisioned.
 *
 * <p>Claiming and releasing a custom domain are registry mutations of two scopes at once:
 * a claim rewrites the sibling claims of its clinic and reads the history of its domain,
 * and a release closes the claim of one domain of its clinic. Both take the same two
 * locks, always in the same order — the clinic's registry first, the domain second — and
 * before touching any row of the registry, so two mutations that share a clinic or a
 * domain queue behind each other. The locks belong to the transaction this adapter opens
 * over the platform pool, so they are held until that transaction commits or rolls back
 * and never outlive the request; mutations of different clinics and different domains keep
 * running in parallel.
 */
@Repository
public class PlatformClinicJdbcAdapter implements PlatformClinicRepository {

    /**
     * Brand of a clinic that has not chosen one yet: the mark the product site shows, a
     * public asset of the frontend served from the clinic's own site. Stored on the clinic
     * row so a new clinic never falls back to the old neutral mark of the app; the auxiliary
     * can replace it (or remove it) from the settings panel like any other brand image.
     */
    static final String DEFAULT_LOGO_URL = "/brand/agendapro-mark.png";
    static final String DEFAULT_FAVICON_URL = "/brand/agendapro-mark.png";

    private static final String SELECT_CLINIC = """
            select id_clinica, slug, nombre, nombre_corto, direccion, telefono,
                   whatsapp, zona_horaria, codigo_pais, activa, eliminada_en,
                   plan, plan_vence_en
              from clinicas
            """;

    private static final RowMapper<Clinic> CLINIC_ROW = (row, number) -> new Clinic(
            row.getLong(1),
            new co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug(row.getString(2)),
            row.getString(3),
            row.getString(4),
            row.getString(5),
            row.getString(6),
            row.getString(7),
            row.getString(8),
            row.getString(9),
            row.getBoolean(10),
            row.getTimestamp(11) == null ? null : row.getTimestamp(11).toInstant(),
            co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan.valueOf(
                    row.getString(12)),
            row.getObject(13, java.time.LocalDate.class));

    /**
     * One transaction-scoped platform lock per normalized domain. Both paths that read
     * and then write the claims of a domain run it first, so a claim and a release of the
     * same domain queue behind each other instead of interleaving, while unrelated domains
     * keep flowing. The key ignores letter case, surrounding blanks and trailing dots, so
     * every accepted spelling of a domain shares one lock.
     */
    private static final String DOMAIN_LOCK = """
            select pg_advisory_xact_lock(
                hashtext('dominio_clinica:' || lower(rtrim(btrim(coalesce(?::text, ''), '.')))))
            """;

    /**
     * One transaction-scoped platform lock per clinic's domain registry. An ordinary save
     * unverifies every other current claim of the clinic, so two saves of different domains
     * of one clinic touch the same rows even though their own domain differs; this lock is
     * the unit that serializes them. Both registry mutations take it before
     * {@link #DOMAIN_LOCK}, a fixed order that cannot form a cycle.
     */
    private static final String CLINIC_REGISTRY_LOCK = """
            select pg_advisory_xact_lock(hashtext('clinica_dominios:' || ?::text))
            """;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    private final RecordAuditEntryUseCase audit;

    public PlatformClinicJdbcAdapter(
            @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc,
            @Qualifier("platformDataSource") DataSource platformDataSource,
            RecordAuditEntryUseCase audit) {
        this.jdbc = platformJdbc;
        this.transactions = new TransactionTemplate(new DataSourceTransactionManager(platformDataSource));
        this.audit = audit;
    }

    @Override
    public List<Clinic> findAll() {
        return jdbc.query(SELECT_CLINIC + " order by id_clinica", CLINIC_ROW);
    }

    @Override
    public Optional<Clinic> findById(long clinicId) {
        return jdbc.query(SELECT_CLINIC + " where id_clinica = ? and eliminada_en is null",
                        CLINIC_ROW, clinicId)
                .stream()
                .findFirst();
    }

    @Override
    public boolean existsBySlug(String slug) {
        Long total = jdbc.queryForObject(
                "select count(*) from clinicas where slug = ?", Long.class, slug);
        return total != null && total > 0;
    }

    @Override
    public boolean isPendingSignup(long clinicId) {
        Boolean pending = jdbc.queryForObject("""
                select exists (select 1 from clinicas
                                where id_clinica = ?
                                  and confirmada_en is null
                                  and activa = false
                                  and eliminada_en is null)
                """, Boolean.class, clinicId);
        return Boolean.TRUE.equals(pending);
    }

    @Override
    public Optional<String> findVerifiedDomain(long clinicId) {
        return jdbc.queryForList("""
                select dominio from dominios_clinica
                 where id_clinica = ? and verificado and liberado_en is null
                 order by dominio
                 limit 1
                """, String.class, clinicId).stream().findFirst();
    }

    @Override
    public Optional<Long> findDomainOwner(String domain) {
        return jdbc.queryForList("""
                select id_clinica from dominios_clinica
                 where lower(dominio) = lower(?) and liberado_en is null
                """, Long.class, domain).stream().findFirst();
    }

    @Override
    public boolean phoneNumberIdInUse(String phoneNumberId, long exceptClinicId) {
        Long total = jdbc.queryForObject("""
                select count(*) from credenciales_whatsapp
                 where phone_number_id = ? and id_clinica <> ?
                """, Long.class, phoneNumberId, exceptClinicId);
        return total != null && total > 0;
    }

    @Override
    public Clinic provision(NewClinic clinic) {
        try {
            return transactions.execute(status -> insert(clinic));
        } catch (DuplicateKeyException duplicate) {
            throw new ConflictException(
                    "CLINIC_CONFLICT", "Ya existe una clínica o un usuario con esos datos.");
        }
    }

    private Clinic insert(NewClinic clinic) {
        boolean active = clinic.confirmedAt() != null;
        Long clinicId = jdbc.queryForObject("""
                insert into clinicas
                    (slug, nombre, nombre_corto, zona_horaria, codigo_pais, prefijo_cita,
                     creado_por, whatsapp, activa, confirmada_en, plan, plan_vence_en)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                returning id_clinica
                """, Long.class,
                clinic.slug(), clinic.name(), clinic.shortName(), clinic.timeZone(),
                clinic.countryCode(), clinic.appointmentPrefix(), clinic.createdBy(), null,
                active,
                active ? java.sql.Timestamp.from(clinic.confirmedAt()) : null,
                clinic.plan().name(), null);

        jdbc.update("""
                insert into configuracion_clinica
                    (id_clinica, logo_url, favicon_url,
                     recordatorio_dia_antes, recordatorio_mismo_dia)
                values (?, ?, ?, ?, ?)
                """, clinicId, DEFAULT_LOGO_URL, DEFAULT_FAVICON_URL,
                clinic.reminderTimes().dayBefore(), clinic.reminderTimes().sameDay());

        for (ClinicDaySchedule day : clinic.schedule().days()) {
            for (ClinicShift shift : day.shifts()) {
                jdbc.update("""
                        insert into horarios_clinica
                            (id_clinica, dia_semana, nombre_turno, hora_inicio, hora_fin, activo)
                        values (?, ?, ?, ?, ?, true)
                        """, clinicId, day.dayOfWeek(), shift.name(), shift.start(), shift.end());
            }
        }

        // correo_verificado_en is written explicitly: the moment comes from the factory
        // that created the first auxiliary (EmailVerificationPolicy in ProvisionClinicService),
        // and is NULL while the account waits for its confirmation link.
        Long firstAssistantId = jdbc.queryForObject("""
                insert into usuarios (nombre, correo, password_hash, activo, id_clinica,
                                      correo_verificado_en)
                values (?, ?, ?, true, ?, ?)
                returning id_usuario
                """, Long.class,
                clinic.firstAssistant().name(), clinic.firstAssistant().email(),
                clinic.firstAssistant().passwordHash(), clinicId,
                clinic.firstAssistant().emailVerifiedAt() == null
                        ? null
                        : java.sql.Timestamp.from(clinic.firstAssistant().emailVerifiedAt()));
        // The first user of a new clinic receives the roles its creation asked for: the
        // platform panel keeps reception plus administration; the public signup, an
        // administrator only.
        for (co.edu.unipamplona.villadent.modules.users.domain.model.Role role
                : clinic.firstRoles()) {
            jdbc.update("""
                    insert into usuario_roles (id_usuario, id_rol)
                    select ?, id_rol from roles where nombre_rol = ?
                    """, firstAssistantId, role.name());
        }

        return new Clinic(clinicId,
                new co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug(clinic.slug()),
                clinic.name(), clinic.shortName(), null, null, null,
                clinic.timeZone(), clinic.countryCode(), active, null,
                clinic.plan(), null);
    }

    @Override
    public void setActive(long clinicId, boolean active) {
        jdbc.update("update clinicas set activa = ? where id_clinica = ? and eliminada_en is null",
                active, clinicId);
    }

    @Override
    public void setPlan(long clinicId,
                        co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan plan,
                        java.time.LocalDate expiresOn) {
        jdbc.update("""
                update clinicas
                   set plan = ?, plan_vence_en = ?
                 where id_clinica = ? and eliminada_en is null
                """, plan.name(),
                expiresOn == null ? null : java.sql.Date.valueOf(expiresOn),
                clinicId);
    }

    @Override
    public void setCustomDomain(long clinicId, String domain) {
        try {
            transactions.executeWithoutResult(status -> {
                // Serializes the registry mutations of this clinic and of this domain before
                // any claim row is read or written.
                lockRegistry(clinicId, domain);
                // Replacing unverifies the previous claims of the clinic, never the one being
                // saved: saving a custom domain is an ordinary settings edit, not a
                // verification.
                jdbc.update("""
                        update dominios_clinica set verificado = false
                         where id_clinica = ? and liberado_en is null and lower(dominio) <> lower(?)
                        """, clinicId, domain);
                boolean reclaimed = releasedBefore(domain);
                List<Long> current = jdbc.queryForList("""
                        select id_dominio from dominios_clinica
                         where id_clinica = ? and lower(dominio) = lower(?) and liberado_en is null
                        """, Long.class, clinicId, domain);
                if (current.isEmpty()) {
                    // A domain that was released before starts unverified: only a fresh
                    // verification from the platform may serve traffic with it again.
                    jdbc.update("""
                            insert into dominios_clinica (dominio, id_clinica, verificado)
                            values (?, ?, ?)
                            """, domain, clinicId, !reclaimed);
                } else if (!reclaimed) {
                    // Same clinic and never released: the claim is verified at once, as
                    // it has always been.
                    jdbc.update(
                            "update dominios_clinica set verificado = true where id_dominio = ?",
                            current.get(0));
                }
                // A reclaimed claim keeps the verification it already has: a pending one
                // stays pending until the platform verifies it and a verified one is not
                // revoked by an ordinary save.
            });
        } catch (DuplicateKeyException duplicate) {
            // Another clinic won the race for the same domain: the partial unique index
            // admits one current claim per domain.
            throw new ConflictException(
                    "CLINIC_DOMAIN_TAKEN", "Ese dominio ya está registrado por otra clínica.");
        }
    }

    /**
     * Locks the registry of one clinic and then one of its domains, always in that order.
     *
     * <p>The clinic comes first because an ordinary save rewrites the sibling claims of the
     * whole clinic, so two saves of different domains of one clinic would otherwise unverify
     * each other's rows. The domain comes second because the decision below reads the history
     * of that domain, whichever clinic holds it. Taking them in a fixed order keeps a claim and
     * a release of the same clinic+domain from waiting for each other in a cycle.
     */
    private void lockRegistry(long clinicId, String domain) {
        jdbc.queryForList(CLINIC_REGISTRY_LOCK, Long.toString(clinicId));
        lockDomain(domain);
    }

    /** Holds the per-domain platform lock for the rest of the current transaction. */
    private void lockDomain(String domain) {
        jdbc.queryForList(DOMAIN_LOCK, domain);
    }

    /** Whether the domain has a released claim before, from any clinic. */
    private boolean releasedBefore(String domain) {
        Boolean released = jdbc.queryForObject("""
                select exists (select 1 from dominios_clinica
                                where lower(dominio) = lower(?) and liberado_en is not null)
                """, Boolean.class, domain);
        return Boolean.TRUE.equals(released);
    }

    @Override
    public boolean releaseDomain(long clinicId, String domain, long releasedBy) {
        Boolean released = transactions.execute(
                status -> releaseClaim(clinicId, domain, releasedBy));
        return Boolean.TRUE.equals(released);
    }

    private boolean releaseClaim(long clinicId, String domain, long releasedBy) {
        // The same registry pair as the claim path, also when the clinic holds nothing to
        // release: a release of this clinic's registry never interleaves with its claims.
        lockRegistry(clinicId, domain);
        int released = jdbc.update("""
                update dominios_clinica
                   set liberado_en = now(), liberado_por = ?, verificado = false
                 where id_clinica = ? and lower(dominio) = lower(?) and liberado_en is null
                """, releasedBy, clinicId, domain);
        return released > 0;
    }

    @Override
    public void saveCredentials(long clinicId, WhatsAppCredentials credentials, Long createdBy) {
        String state = hasText(credentials.reminderTemplate())
                && hasText(credentials.confirmationTemplate())
                && hasText(credentials.verificationTemplate())
                ? "conectado" : "conectado_sin_plantillas";
        transactions.executeWithoutResult(status -> jdbc.update("""
                insert into credenciales_whatsapp
                    (id_clinica, phone_number_id, numero_negocio, token_cifrado,
                     plantilla_recordatorio, plantilla_verificacion, plantilla_confirmacion,
                     idioma_plantilla, origen, waba_id, pin_cifrado, estado_conexion,
                     conectado_en, actualizado_por, actualizado_en, activo, creado_por)
                values (?, ?, ?, ?, ?, ?, ?, ?, 'manual', null, null, ?, now(), ?, now(), true, ?)
                on conflict (id_clinica) do update set
                    phone_number_id = excluded.phone_number_id,
                    numero_negocio = excluded.numero_negocio,
                    token_cifrado = excluded.token_cifrado,
                    plantilla_recordatorio = excluded.plantilla_recordatorio,
                    plantilla_verificacion = excluded.plantilla_verificacion,
                    plantilla_confirmacion = excluded.plantilla_confirmacion,
                    idioma_plantilla = excluded.idioma_plantilla,
                    origen = 'manual',
                    waba_id = null,
                    pin_cifrado = null,
                    estado_conexion = excluded.estado_conexion,
                    conectado_en = excluded.conectado_en,
                    desconectado_en = null,
                    motivo_desconexion = null,
                    actualizado_por = excluded.actualizado_por,
                    actualizado_en = excluded.actualizado_en,
                    activo = true,
                    creado_por = coalesce(credenciales_whatsapp.creado_por, excluded.creado_por)
                """, clinicId, credentials.phoneNumberId(), credentials.businessNumber(),
                credentials.encryptedToken(), credentials.reminderTemplate(),
                credentials.verificationTemplate(), credentials.confirmationTemplate(),
                credentials.language(), state, createdBy, createdBy));
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    @Override
    public void saveEmailCredentials(long clinicId, EmailCredentials credentials, Long createdBy) {
        transactions.executeWithoutResult(status -> jdbc.update("""
                insert into credenciales_correo
                    (id_clinica, host, puerto, usuario, secreto_cifrado,
                     remitente, remitente_nombre, activo, creado_por)
                values (?, ?, ?, ?, ?, ?, ?, true, ?)
                on conflict (id_clinica) do update set
                    host = excluded.host,
                    puerto = excluded.puerto,
                    usuario = excluded.usuario,
                    secreto_cifrado = excluded.secreto_cifrado,
                    remitente = excluded.remitente,
                    remitente_nombre = excluded.remitente_nombre,
                    activo = true,
                    creado_por = coalesce(credenciales_correo.creado_por, excluded.creado_por)
                """, clinicId, credentials.host(), credentials.port(), credentials.user(),
                credentials.encryptedSecret(), credentials.sender(), credentials.senderName(),
                createdBy));
    }

    @Override
    public ClinicDataExport exportClinicData(long clinicId) {
        return jdbc.query("""
                select id_clinica, slug, nombre, nombre_corto, direccion, telefono, whatsapp,
                       zona_horaria, codigo_pais, activa, creado_en, eliminada_en
                  from clinicas
                 where id_clinica = ?
                   and eliminada_en is null
                """, (rs, rowNumber) -> new ClinicDataExport(
                        rs.getLong("id_clinica"),
                        rs.getString("slug"),
                        rs.getString("nombre"),
                        rs.getString("nombre_corto"),
                        rs.getString("direccion"),
                        rs.getString("telefono"),
                        rs.getString("whatsapp"),
                        rs.getString("zona_horaria"),
                        rs.getString("codigo_pais"),
                        rs.getBoolean("activa"),
                        instant(rs.getTimestamp("creado_en")),
                        instant(rs.getTimestamp("eliminada_en")),
                        settingsOf(clinicId),
                        scheduleOf(clinicId),
                        proceduresOf(clinicId),
                        domainsOf(clinicId),
                        whatsAppOf(clinicId),
                        emailOf(clinicId),
                        staffOf(clinicId),
                        dentistsOf(clinicId),
                        assistantsOf(clinicId),
                        patientsOf(clinicId),
                        appointmentsOf(clinicId),
                        authorizationsOf(clinicId)), clinicId)
                .stream()
                .findFirst()
                .orElseThrow(() -> new co.edu.unipamplona.villadent.shared.error.NotFoundException(
                        "No se encontró la clínica."));
    }

    @Override
    public ClinicImageAssets findImageAssets(long clinicId) {
        List<String> gallery = jdbc.queryForList("""
                select public_id from imagenes_clinica
                 where id_clinica = ? and public_id is not null
                """, String.class, clinicId);
        List<String> assistants = jdbc.queryForList("""
                select foto_public_id from auxiliares
                 where id_clinica = ? and foto_public_id is not null
                """, String.class, clinicId);
        List<String> dentists = jdbc.queryForList("""
                select foto_public_id from odontologos
                 where id_clinica = ? and foto_public_id is not null
                """, String.class, clinicId);
        return new ClinicImageAssets(gallery, assistants, dentists);
    }

    @Override
    public ClinicMetrics findMetrics(
            long clinicId, LocalDate monthStart, LocalDate monthEnd, Instant windowStart) {
        return jdbc.queryForObject("""
                select
                  (select count(*) from citas c
                    where c.id_clinica = ? and c.fecha between ? and ?
                      and c.estado <> 'CANCELADA') as citas_mes,
                  (select count(*) from pacientes p where p.id_clinica = ?) as pacientes,
                  (select count(*) from odontologos d
                    where d.id_clinica = ? and d.activo = true) as odontologos,
                  (select count(*) from recordatorios r
                    where r.id_clinica = ? and r.estado_envio = 'ENVIADO'
                      and r.fecha_envio >= ?) as enviados,
                  (select count(*) from recordatorios r
                    where r.id_clinica = ? and r.estado_envio = 'FALLIDO'
                      and coalesce(r.fecha_envio, r.actualizado_en) >= ?) as fallidos,
                  (select max(u.ultimo_acceso_en) from usuarios u
                    where u.id_clinica = ?) as ultimo_acceso
                """, (rs, rowNum) -> new ClinicMetrics(
                        rs.getLong("citas_mes"),
                        rs.getLong("pacientes"),
                        rs.getLong("odontologos"),
                        rs.getLong("enviados"),
                        rs.getLong("fallidos"),
                        instant(rs.getTimestamp("ultimo_acceso"))),
                clinicId, java.sql.Date.valueOf(monthStart), java.sql.Date.valueOf(monthEnd),
                clinicId, clinicId,
                clinicId, Timestamp.from(windowStart),
                clinicId, Timestamp.from(windowStart),
                clinicId);
    }

    @Override
    public void purgeClinic(long clinicId, Instant deletedAt) {
        Timestamp timestamp = Timestamp.from(deletedAt);
        transactions.executeWithoutResult(status -> {
            // Lock the clinic row first so a concurrent purge of the same clinic queues
            // behind this transaction and then observes the tombstone instead of deleting
            // the (already gone) rows a second time.
            List<Map<String, Object>> locked = jdbc.queryForList(
                    "select activa, eliminada_en, slug from clinicas where id_clinica = ? for update",
                    clinicId);
            if (locked.isEmpty() || locked.get(0).get("eliminada_en") != null) {
                throw new ClinicNotFoundException();
            }
            if (Boolean.TRUE.equals(locked.get(0).get("activa"))) {
                throw new ConflictException(
                        "CLINIC_ACTIVE", "Suspende la clínica antes de eliminarla.");
            }
            String slug = String.valueOf(locked.get(0).get("slug"));
            deleteClinicScopedRows(clinicId);
            jdbc.update("""
                    update clinicas
                       set activa = false,
                           eliminada_en = ?,
                           nombre = 'Clínica eliminada',
                           nombre_corto = 'Eliminada',
                           direccion = null,
                           telefono = null,
                           whatsapp = null
                     where id_clinica = ?
                    """, timestamp, clinicId);
            // La bitácora de plataforma no tiene id_clinica, así que sobrevive a la purga
            // y conserva el registro «clínica eliminada» de esta operación.
            audit.record(RecordAuditEntryCommand.platform(
                    AuditAction.ELIMINAR_CLINICA,
                    AuditTargetType.CLINICA,
                    String.valueOf(clinicId),
                    clinicId,
                    slug));
        });
    }

    @Override
    public List<Long> findExpiredPendingSignupIds(Instant cutoff) {
        return jdbc.queryForList("""
                select c.id_clinica
                  from clinicas c
                 where c.confirmada_en is null
                   and c.eliminada_en is null
                   and c.creado_en < ?
                   -- Only clinics born from the public signup expire; a clinic seeded or
                   -- provisioned another way never has a signup token.
                   and exists (select 1 from tokens_registro_clinica t
                                where t.id_clinica = c.id_clinica)
                 order by c.id_clinica
                """, Long.class, Timestamp.from(cutoff));
    }

    @Override
    public boolean purgePendingSignup(long clinicId) {
        boolean[] purged = {false};
        transactions.executeWithoutResult(status -> {
            List<Map<String, Object>> locked = jdbc.queryForList(
                    "select confirmada_en, eliminada_en from clinicas where id_clinica = ? for update",
                    clinicId);
            if (locked.isEmpty()
                    || locked.get(0).get("eliminada_en") != null
                    || locked.get(0).get("confirmada_en") != null) {
                return;
            }
            deleteClinicScopedRows(clinicId);
            jdbc.update("delete from clinicas where id_clinica = ?", clinicId);
            purged[0] = true;
        });
        return purged[0];
    }

    /**
     * Deletes every clinic-scoped row of one clinic, in foreign-key safe order. Shared by
     * the RF16 offboarding tombstone and the RF18 expired-signup hard delete so both paths
     * keep exactly the same shape. The caller owns the transaction and the {@code clinicas}
     * step.
     */
    private void deleteClinicScopedRows(long clinicId) {
        jdbc.update("delete from auditoria_clinica where id_clinica = ?", clinicId);
        jdbc.update("delete from sitio_clinica_version where id_clinica = ?", clinicId);
        jdbc.update("delete from sitio_clinica where id_clinica = ?", clinicId);
        jdbc.update("delete from recordatorios where id_clinica = ?", clinicId);
        jdbc.update("delete from autorizaciones_datos_personales where id_clinica = ?", clinicId);
        jdbc.update("delete from citas where id_clinica = ?", clinicId);
        jdbc.update("delete from reportes_generados where id_clinica = ?", clinicId);
        jdbc.update("delete from procedimiento_odontologos where id_clinica = ?", clinicId);
        jdbc.update("delete from horarios_odontologo where id_clinica = ?", clinicId);
        jdbc.update("delete from odontologos where id_clinica = ?", clinicId);
        jdbc.update("delete from codigos_recuperacion_mfa where id_clinica = ?", clinicId);
        jdbc.update("delete from tokens_restablecimiento_password where id_clinica = ?", clinicId);
        jdbc.update("delete from codigos_cambio_password where id_clinica = ?", clinicId);
        jdbc.update("delete from tokens_registro_clinica where id_clinica = ?", clinicId);
        jdbc.update("delete from tokens_verificacion_correo where id_clinica = ?", clinicId);
        jdbc.update("delete from auxiliares where id_clinica = ?", clinicId);
        jdbc.update("delete from intenciones_embedded_signup where id_clinica = ?", clinicId);
        jdbc.update("delete from credenciales_whatsapp where id_clinica = ?", clinicId);
        jdbc.update("delete from credenciales_correo where id_clinica = ?", clinicId);
        jdbc.update("delete from dominios_clinica where id_clinica = ?", clinicId);
        jdbc.update("""
                delete from usuario_roles
                 where id_usuario in (select id_usuario from usuarios where id_clinica = ?)
                """, clinicId);
        jdbc.update("delete from usuarios where id_clinica = ?", clinicId);
        jdbc.update("delete from pacientes where id_clinica = ?", clinicId);
        jdbc.update("delete from procedimientos where id_clinica = ?", clinicId);
        jdbc.update("delete from codigos_verificacion where id_clinica = ?", clinicId);
        jdbc.update("delete from tokens_verificacion where id_clinica = ?", clinicId);
        jdbc.update("delete from imagenes_clinica where id_clinica = ?", clinicId);
        jdbc.update("delete from horarios_clinica where id_clinica = ?", clinicId);
        jdbc.update("delete from configuracion_clinica where id_clinica = ?", clinicId);
    }

    private ClinicDataExport.ClinicSettingsExport settingsOf(long clinicId) {
        return jdbc.query("""
                select logo_url, color_primario, color_acento, descripcion_sitio, politica_privacidad,
                       recordatorio_dia_antes, recordatorio_mismo_dia, favicon_url
                  from configuracion_clinica
                 where id_clinica = ?
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicSettingsExport(
                        rs.getString("logo_url"),
                        rs.getString("color_primario"),
                        rs.getString("color_acento"),
                        rs.getString("descripcion_sitio"),
                        rs.getString("politica_privacidad"),
                        rs.getObject("recordatorio_dia_antes", LocalTime.class),
                        rs.getObject("recordatorio_mismo_dia", LocalTime.class),
                        rs.getString("favicon_url")), clinicId)
                .stream()
                .findFirst()
                .orElse(null);
    }

    private List<ClinicDataExport.ClinicScheduleExport> scheduleOf(long clinicId) {
        return jdbc.query("""
                select dia_semana, nombre_turno, hora_inicio, hora_fin, activo
                  from horarios_clinica
                 where id_clinica = ?
                 order by dia_semana, hora_inicio
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicScheduleExport(
                        rs.getInt("dia_semana"),
                        rs.getString("nombre_turno"),
                        rs.getObject("hora_inicio", LocalTime.class),
                        rs.getObject("hora_fin", LocalTime.class),
                        rs.getBoolean("activo")), clinicId);
    }

    private List<ClinicDataExport.ClinicProcedureExport> proceduresOf(long clinicId) {
        return jdbc.query("""
                select id_procedimiento, nombre, duracion_min, activo
                  from procedimientos
                 where id_clinica = ?
                 order by id_procedimiento
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicProcedureExport(
                        rs.getLong("id_procedimiento"),
                        rs.getString("nombre"),
                        rs.getInt("duracion_min"),
                        rs.getBoolean("activo")), clinicId);
    }

    private List<ClinicDataExport.ClinicDomainExport> domainsOf(long clinicId) {
        return jdbc.query("""
                select dominio, verificado
                  from dominios_clinica
                 where id_clinica = ? and liberado_en is null
                 order by dominio
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicDomainExport(
                        rs.getString("dominio"),
                        rs.getBoolean("verificado")), clinicId);
    }

    private ClinicDataExport.ClinicWhatsAppExport whatsAppOf(long clinicId) {
        return jdbc.query("""
                select phone_number_id, numero_negocio, idioma_plantilla, activo
                  from credenciales_whatsapp
                 where id_clinica = ?
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicWhatsAppExport(
                        rs.getString("phone_number_id"),
                        rs.getString("numero_negocio"),
                        rs.getString("idioma_plantilla"),
                        rs.getBoolean("activo")), clinicId)
                .stream()
                .findFirst()
                .orElse(null);
    }

    private ClinicDataExport.ClinicEmailExport emailOf(long clinicId) {
        return jdbc.query("""
                select host, puerto, usuario, remitente, remitente_nombre, activo
                  from credenciales_correo
                 where id_clinica = ?
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicEmailExport(
                        rs.getString("host"),
                        rs.getInt("puerto"),
                        rs.getString("usuario"),
                        rs.getString("remitente"),
                        rs.getString("remitente_nombre"),
                        rs.getBoolean("activo")), clinicId)
                .stream()
                .findFirst()
                .orElse(null);
    }

    private List<ClinicDataExport.ClinicStaffExport> staffOf(long clinicId) {
        return jdbc.query("""
                select id_usuario, nombre, correo, activo, correo_verificado_en,
                       debe_cambiar_password, totp_activado_en
                  from usuarios
                 where id_clinica = ?
                 order by id_usuario
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicStaffExport(
                        rs.getLong("id_usuario"),
                        rs.getString("nombre"),
                        rs.getString("correo"),
                        rs.getBoolean("activo"),
                        instant(rs.getTimestamp("correo_verificado_en")),
                        rs.getBoolean("debe_cambiar_password"),
                        rs.getTimestamp("totp_activado_en") != null,
                        rolesOf(rs.getLong("id_usuario"))), clinicId);
    }

    private List<ClinicDataExport.ClinicDentistExport> dentistsOf(long clinicId) {
        return jdbc.query("""
                select id_odontologo, nombre, especialidad, primer_nombre, segundo_nombre,
                       primer_apellido, segundo_apellido, foto_url, titulos_academicos,
                       descripcion, activo
                  from odontologos
                 where id_clinica = ?
                 order by id_odontologo
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicDentistExport(
                        rs.getLong("id_odontologo"),
                        rs.getString("nombre"),
                        rs.getString("especialidad"),
                        rs.getString("primer_nombre"),
                        rs.getString("segundo_nombre"),
                        rs.getString("primer_apellido"),
                        rs.getString("segundo_apellido"),
                        rs.getString("foto_url"),
                        strings(rs.getArray("titulos_academicos")),
                        rs.getString("descripcion"),
                        rs.getBoolean("activo")), clinicId);
    }

    private List<ClinicDataExport.ClinicAssistantExport> assistantsOf(long clinicId) {
        return jdbc.query("""
                select id_auxiliar, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido,
                       foto_url, descripcion, activo
                  from auxiliares
                 where id_clinica = ?
                 order by id_auxiliar
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicAssistantExport(
                        rs.getLong("id_auxiliar"),
                        rs.getString("primer_nombre"),
                        rs.getString("segundo_nombre"),
                        rs.getString("primer_apellido"),
                        rs.getString("segundo_apellido"),
                        rs.getString("foto_url"),
                        rs.getString("descripcion"),
                        rs.getBoolean("activo")), clinicId);
    }

    private List<ClinicDataExport.ClinicPatientExport> patientsOf(long clinicId) {
        return jdbc.query("""
                select id_paciente, nombre_completo, telefono, activo, creado_en
                  from pacientes
                 where id_clinica = ?
                 order by id_paciente
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicPatientExport(
                        rs.getLong("id_paciente"),
                        rs.getString("nombre_completo"),
                        rs.getString("telefono"),
                        rs.getBoolean("activo"),
                        instant(rs.getTimestamp("creado_en"))), clinicId);
    }

    private List<ClinicDataExport.ClinicAppointmentExport> appointmentsOf(long clinicId) {
        return jdbc.query("""
                select id_cita, codigo, id_paciente, id_odontologo, id_procedimiento, fecha, hora,
                       duracion_min, estado, origen, creado_en
                  from citas
                 where id_clinica = ?
                 order by id_cita
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicAppointmentExport(
                        rs.getLong("id_cita"),
                        rs.getString("codigo"),
                        rs.getLong("id_paciente"),
                        rs.getLong("id_odontologo"),
                        rs.getLong("id_procedimiento"),
                        rs.getObject("fecha", LocalDate.class),
                        rs.getObject("hora", LocalTime.class),
                        rs.getInt("duracion_min"),
                        rs.getString("estado"),
                        rs.getString("origen"),
                        instant(rs.getTimestamp("creado_en"))), clinicId);
    }

    private List<ClinicDataExport.ClinicAuthorizationExport> authorizationsOf(long clinicId) {
        return jdbc.query("""
                select id_paciente, id_cita, whatsapp, version_politica, otorgado_en
                  from autorizaciones_datos_personales
                 where id_clinica = ?
                 order by otorgado_en
                """, (rs, rowNumber) -> new ClinicDataExport.ClinicAuthorizationExport(
                        rs.getLong("id_paciente"),
                        rs.getLong("id_cita"),
                        rs.getBoolean("whatsapp"),
                        rs.getString("version_politica"),
                        instant(rs.getTimestamp("otorgado_en"))), clinicId);
    }

    private List<String> rolesOf(long userId) {
        return jdbc.queryForList("""
                select r.nombre_rol
                  from usuario_roles ur
                  join roles r on r.id_rol = ur.id_rol
                 where ur.id_usuario = ?
                 order by r.nombre_rol
                """, String.class, userId);
    }

    private static Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }

    private static List<String> strings(java.sql.Array array) {
        if (array == null) {
            return List.of();
        }
        try {
            String[] values = (String[]) array.getArray();
            return values == null ? List.of() : java.util.Arrays.asList(values);
        } catch (java.sql.SQLException ex) {
            throw new IllegalStateException("No se pudo leer un arreglo de texto.", ex);
        }
    }
}
