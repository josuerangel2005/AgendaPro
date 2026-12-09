package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordChangeCode;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeRepository;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/**
 * The email change-password codes, written with plain SQL because two of their
 * operations must be decided by the database:
 *
 * <ul>
 *   <li>counting a wrong confirmation is one conditional update, so the fifth failure
 *       kills the code atomically, and</li>
 *   <li>marking a code as used and superseding the previous one are conditional updates,
 *       so a code can never be spent twice or survive a new send.</li>
 * </ul>
 *
 * <p>Two pools, one row: an account of a clinic goes through the application pool, which
 * row level security filters, and a platform account (no clinic) through the platform
 * pool, exactly like {@code MfaJdbcAdapter}. The clinic is always part of the
 * {@code where} clause as well, so the query is right even when row level security is not
 * the one deciding.
 */
@Repository
public class PasswordChangeCodePersistenceAdapter implements PasswordChangeCodeRepository {

    private static final String CLINIC_FILTER = "id_clinica = ?";
    private static final String PLATFORM_FILTER = "id_clinica is null";

    private static final RowMapper<PasswordChangeCode> ROW_MAPPER =
            PasswordChangeCodePersistenceAdapter::mapRow;

    private final JdbcTemplate clinicJdbc;
    private final JdbcTemplate platformJdbc;

    public PasswordChangeCodePersistenceAdapter(
            JdbcTemplate clinicJdbc, @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc) {
        this.clinicJdbc = clinicJdbc;
        this.platformJdbc = platformJdbc;
    }

    @Override
    public PasswordChangeCode save(Long clinicId, PasswordChangeCode code) {
        JdbcTemplate jdbc = jdbcFor(clinicId);
        if (code.id() == null) {
            Long id = jdbc.queryForObject("""
                    insert into codigos_cambio_password
                        (id_clinica, id_usuario, hash_codigo, intentos, expira_en, usado_en, creado_en)
                    values (?, ?, ?, ?, ?, ?, ?)
                    returning id_codigo
                    """, Long.class,
                    clinicId, code.userId(), code.codeHash(), code.attempts(),
                    timestamp(code.expiresAt()), timestamp(code.usedAt()), timestamp(code.createdAt()));
            return new PasswordChangeCode(id, code.userId(), code.codeHash(), code.attempts(),
                    code.expiresAt(), code.usedAt(), code.createdAt());
        }
        String sql = """
                update codigos_cambio_password
                   set hash_codigo = ?, intentos = ?, expira_en = ?, usado_en = ?
                 where id_codigo = ? and %s
                """.formatted(filter(clinicId));
        if (clinicId == null) {
            jdbc.update(sql, code.codeHash(), code.attempts(), timestamp(code.expiresAt()),
                    timestamp(code.usedAt()), code.id());
        } else {
            jdbc.update(sql, code.codeHash(), code.attempts(), timestamp(code.expiresAt()),
                    timestamp(code.usedAt()), code.id(), clinicId);
        }
        return code;
    }

    @Override
    public Optional<PasswordChangeCode> findActive(Long clinicId, Long userId, Instant now) {
        String sql = """
                select id_codigo, id_usuario, hash_codigo, intentos, expira_en, usado_en, creado_en
                  from codigos_cambio_password
                 where id_usuario = ?
                   and %s
                   and usado_en is null
                   and intentos < ?
                   and expira_en > ?
                 order by id_codigo desc
                 limit 1
                """.formatted(filter(clinicId));
        JdbcTemplate jdbc = jdbcFor(clinicId);
        List<PasswordChangeCode> found = clinicId == null
                ? jdbc.query(sql, ROW_MAPPER, userId, PasswordChangeCode.MAX_ATTEMPTS, timestamp(now))
                : jdbc.query(sql, ROW_MAPPER, userId, clinicId,
                        PasswordChangeCode.MAX_ATTEMPTS, timestamp(now));
        return found.stream().findFirst();
    }

    @Override
    public void registerFailedAttempt(Long clinicId, Long codeId, Instant now) {
        String sql = """
                update codigos_cambio_password
                   set intentos = intentos + 1
                 where id_codigo = ?
                   and %s
                   and usado_en is null
                   and intentos < ?
                   and expira_en > ?
                """.formatted(filter(clinicId));
        JdbcTemplate jdbc = jdbcFor(clinicId);
        if (clinicId == null) {
            jdbc.update(sql, codeId, PasswordChangeCode.MAX_ATTEMPTS, timestamp(now));
        } else {
            jdbc.update(sql, codeId, clinicId, PasswordChangeCode.MAX_ATTEMPTS, timestamp(now));
        }
    }

    @Override
    public void markUsed(Long clinicId, Long codeId, Instant now) {
        String sql = """
                update codigos_cambio_password
                   set usado_en = ?
                 where id_codigo = ?
                   and %s
                   and usado_en is null
                """.formatted(filter(clinicId));
        JdbcTemplate jdbc = jdbcFor(clinicId);
        if (clinicId == null) {
            jdbc.update(sql, timestamp(now), codeId);
        } else {
            jdbc.update(sql, timestamp(now), codeId, clinicId);
        }
    }

    @Override
    public void invalidateActive(Long clinicId, Long userId, Instant now) {
        String sql = """
                update codigos_cambio_password
                   set usado_en = ?
                 where id_usuario = ?
                   and %s
                   and usado_en is null
                """.formatted(filter(clinicId));
        JdbcTemplate jdbc = jdbcFor(clinicId);
        if (clinicId == null) {
            jdbc.update(sql, timestamp(now), userId);
        } else {
            jdbc.update(sql, timestamp(now), userId, clinicId);
        }
    }

    @Override
    public long countCreatedSince(Long clinicId, Long userId, Instant since) {
        String sql = """
                select count(*)
                  from codigos_cambio_password
                 where id_usuario = ?
                   and %s
                   and creado_en > ?
                """.formatted(filter(clinicId));
        JdbcTemplate jdbc = jdbcFor(clinicId);
        Long total = clinicId == null
                ? jdbc.queryForObject(sql, Long.class, userId, timestamp(since))
                : jdbc.queryForObject(sql, Long.class, userId, clinicId, timestamp(since));
        return total == null ? 0L : total;
    }

    private JdbcTemplate jdbcFor(Long clinicId) {
        return clinicId == null ? platformJdbc : clinicJdbc;
    }

    private static String filter(Long clinicId) {
        return clinicId == null ? PLATFORM_FILTER : CLINIC_FILTER;
    }

    private static PasswordChangeCode mapRow(ResultSet row, int rowNumber) throws SQLException {
        Timestamp usedAt = row.getTimestamp("usado_en");
        return new PasswordChangeCode(
                row.getLong("id_codigo"),
                row.getLong("id_usuario"),
                row.getString("hash_codigo"),
                row.getInt("intentos"),
                row.getTimestamp("expira_en").toInstant(),
                usedAt == null ? null : usedAt.toInstant(),
                row.getTimestamp("creado_en").toInstant());
    }

    private static Timestamp timestamp(Instant instant) {
        return instant == null ? null : Timestamp.from(instant);
    }
}
