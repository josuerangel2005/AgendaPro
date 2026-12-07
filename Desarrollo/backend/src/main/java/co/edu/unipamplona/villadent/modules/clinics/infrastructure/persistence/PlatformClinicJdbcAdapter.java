package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicDaySchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicShift;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import java.util.List;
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

    private static final String SELECT_CLINIC = """
            select id_clinica, slug, nombre, nombre_corto, direccion, telefono,
                   whatsapp, zona_horaria, codigo_pais, activa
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
            row.getBoolean(10));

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

    public PlatformClinicJdbcAdapter(
            @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc,
            @Qualifier("platformDataSource") DataSource platformDataSource) {
        this.jdbc = platformJdbc;
        this.transactions = new TransactionTemplate(new DataSourceTransactionManager(platformDataSource));
    }

    @Override
    public List<Clinic> findAll() {
        return jdbc.query(SELECT_CLINIC + " order by id_clinica", CLINIC_ROW);
    }

    @Override
    public Optional<Clinic> findById(long clinicId) {
        return jdbc.query(SELECT_CLINIC + " where id_clinica = ?", CLINIC_ROW, clinicId)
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
        Long clinicId = jdbc.queryForObject("""
                insert into clinicas
                    (slug, nombre, nombre_corto, zona_horaria, codigo_pais, prefijo_cita,
                     creado_por, whatsapp)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                returning id_clinica
                """, Long.class,
                clinic.slug(), clinic.name(), clinic.shortName(), clinic.timeZone(),
                clinic.countryCode(), clinic.appointmentPrefix(), clinic.createdBy(), null);

        jdbc.update("""
                insert into configuracion_clinica
                    (id_clinica, recordatorio_dia_antes, recordatorio_mismo_dia)
                values (?, ?, ?)
                """, clinicId, clinic.reminderTimes().dayBefore(), clinic.reminderTimes().sameDay());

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
        // The first user of a new clinic is its owner: reception plus administration.
        for (String role : new String[] {"AUXILIAR", "ADMIN"}) {
            jdbc.update("""
                    insert into usuario_roles (id_usuario, id_rol)
                    select ?, id_rol from roles where nombre_rol = ?
                    """, firstAssistantId, role);
        }

        return new Clinic(clinicId,
                new co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSlug(clinic.slug()),
                clinic.name(), clinic.shortName(), null, null, null,
                clinic.timeZone(), clinic.countryCode(), true);
    }

    @Override
    public void setActive(long clinicId, boolean active) {
        jdbc.update("update clinicas set activa = ? where id_clinica = ?", active, clinicId);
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
}
