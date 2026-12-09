package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.support.TransactionTemplate;
import javax.sql.DataSource;

/**
 * Persistence of the public signup through the platform pool: the clinic is still inactive
 * and the request has no tenant, so neither the tenant filter nor row level security may
 * scope these reads and writes.
 */
@Repository
public class ClinicSignupJdbcAdapter implements ClinicSignupRepository {

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;

    public ClinicSignupJdbcAdapter(
            @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc,
            @Qualifier("platformDataSource") DataSource platformDataSource) {
        this.jdbc = platformJdbc;
        this.transactions = new TransactionTemplate(new DataSourceTransactionManager(platformDataSource));
    }

    /** Counts tombstones too: a deleted clinic keeps its address reserved. */
    @Override
    public boolean slugTaken(String slug) {
        Long total = jdbc.queryForObject(
                "select count(*) from clinicas where slug = ?", Long.class, slug);
        return total != null && total > 0;
    }

    @Override
    public boolean emailTaken(String email) {
        Boolean exists = jdbc.queryForObject("""
                select exists (select 1 from usuarios where lower(correo) = lower(?))
                """, Boolean.class, email);
        return Boolean.TRUE.equals(exists);
    }

    @Override
    public Optional<PendingSignup> findPendingByEmail(String email) {
        return jdbc.query("""
                select u.id_clinica, u.id_usuario, u.nombre, u.correo, c.slug, c.nombre
                  from usuarios u
                  join clinicas c on c.id_clinica = u.id_clinica
                 where lower(u.correo) = lower(?)
                   and u.correo_verificado_en is null
                   and c.confirmada_en is null
                   and c.eliminada_en is null
                """,
                (row, rowNumber) -> new PendingSignup(
                        row.getLong("id_clinica"), row.getLong("id_usuario"),
                        row.getString("nombre"), row.getString("correo"),
                        row.getString("slug"), row.getString("nombre")),
                email).stream().findFirst();
    }

    @Override
    public Optional<Long> adminUserId(long clinicId, String email) {
        return jdbc.queryForList("""
                select id_usuario from usuarios
                 where id_clinica = ? and lower(correo) = lower(?)
                """, Long.class, clinicId, email).stream().findFirst();
    }

    @Override
    public void saveToken(
            long clinicId, long userId, String tokenHash, Instant expiresAt, Instant createdAt) {
        try {
            jdbc.update("""
                    insert into tokens_registro_clinica
                        (id_clinica, id_usuario, hash_token, expira_en, creado_en)
                    values (?, ?, ?, ?, ?)
                    """, clinicId, userId, tokenHash,
                    Timestamp.from(expiresAt), Timestamp.from(createdAt));
        } catch (DuplicateKeyException duplicate) {
            throw new IllegalStateException("El token de registro ya existe.", duplicate);
        }
    }

    @Override
    public Optional<Reference> consume(String tokenHash, Instant now) {
        Timestamp moment = Timestamp.from(now);
        int marked = jdbc.update("""
                update tokens_registro_clinica
                   set usado_en = ?
                 where hash_token = ?
                   and usado_en is null
                   and expira_en > ?
                """, moment, tokenHash, moment);
        if (marked == 0) {
            return Optional.empty();
        }
        return jdbc.query("""
                select id_clinica, id_usuario
                  from tokens_registro_clinica
                 where hash_token = ?
                """,
                (row, rowNumber) -> new Reference(
                        row.getLong("id_clinica"), row.getLong("id_usuario")),
                tokenHash).stream().findFirst();
    }

    @Override
    public void invalidateActive(long clinicId, long userId, Instant now) {
        jdbc.update("""
                update tokens_registro_clinica
                   set usado_en = ?
                 where id_clinica = ?
                   and id_usuario = ?
                   and usado_en is null
                """, Timestamp.from(now), clinicId, userId);
    }

    @Override
    public long countCreatedSince(long clinicId, long userId, Instant since) {
        Long total = jdbc.queryForObject("""
                select count(*)
                  from tokens_registro_clinica
                 where id_clinica = ?
                   and id_usuario = ?
                   and creado_en > ?
                """, Long.class, clinicId, userId, Timestamp.from(since));
        return total == null ? 0 : total;
    }

    @Override
    public Optional<String> confirm(long clinicId, long userId, Instant now) {
        Optional<String> slug = transactions.execute(status -> {
            List<String> activated = jdbc.queryForList("""
                    update clinicas
                       set activa = true, confirmada_en = ?
                     where id_clinica = ?
                       and confirmada_en is null
                       and eliminada_en is null
                    returning slug
                    """, String.class, Timestamp.from(now), clinicId);
            if (activated.isEmpty()) {
                return Optional.<String>empty();
            }
            int verified = jdbc.update("""
                    update usuarios
                       set correo_verificado_en = ?
                     where id_clinica = ?
                       and id_usuario = ?
                       and correo_verificado_en is null
                    """, Timestamp.from(now), clinicId, userId);
            if (verified == 0) {
                throw new IllegalStateException(
                        "La clínica se activó pero su administrador no es el esperado.");
            }
            return Optional.of(activated.get(0));
        });
        return slug == null ? Optional.empty() : slug;
    }
}
