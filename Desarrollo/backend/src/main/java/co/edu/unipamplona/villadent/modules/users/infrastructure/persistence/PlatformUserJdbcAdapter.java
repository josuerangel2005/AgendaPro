package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads and writes the platform staff rows ({@code id_clinica IS NULL}) through
 * the platform pool.
 *
 * <p>Row level security filters {@code usuarios} by the clinic of the request, and
 * a platform session has no clinic, so the clinic pool can neither read nor write
 * these rows on purpose (spec section 4.3). Platform administration is the only
 * path allowed to touch them, and it is the only caller of this adapter. The
 * clinic staff users keep using {@link UserPersistenceAdapter}.
 */
@Repository
public class PlatformUserJdbcAdapter {

    private static final String SELECT_PLATFORM_USERS = """
            select u.id_usuario, u.nombre, u.correo, u.password_hash, u.activo,
                   (select string_agg(r.nombre_rol, ',' order by r.nombre_rol)
                      from usuario_roles ur
                      join roles r on r.id_rol = ur.id_rol
                     where ur.id_usuario = u.id_usuario) as roles,
                   u.correo_verificado_en, u.totp_secret_cifrado, u.totp_activado_en,
                   u.totp_ultimo_paso, u.version_sesion, u.debe_cambiar_password
              from usuarios u
             where u.id_clinica is null
            """;

    private static final String EXISTS_ACTIVE_BY_ROLE = """
            select count(*)
              from usuarios u
              join usuario_roles ur on ur.id_usuario = u.id_usuario
              join roles r on r.id_rol = ur.id_rol
             where u.id_clinica is null
               and u.activo
               and r.nombre_rol = ?
            """;

    private static final String INSERT = """
            insert into usuarios (nombre, correo, password_hash, activo, id_clinica,
                                  correo_verificado_en, debe_cambiar_password)
            values (?, ?, ?, ?, null, ?, ?)
            returning id_usuario
            """;

    private static final String INSERT_ROLE = """
            insert into usuario_roles (id_usuario, id_rol)
            values (?, (select id_rol from roles where nombre_rol = ?))
            """;

    private static final String DELETE_ROLES = "delete from usuario_roles where id_usuario = ?";

    private static final String UPDATE = """
            update usuarios
               set nombre = ?,
                   correo = ?,
                   activo = ?,
                   correo_verificado_en = ?,
                   debe_cambiar_password = ?,
                   actualizado_en = now()
             where id_usuario = ?
               and id_clinica is null
            """;

    private final JdbcTemplate platformJdbc;

    public PlatformUserJdbcAdapter(@Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc) {
        this.platformJdbc = platformJdbc;
    }

    public Optional<User> findByEmail(String email) {
        List<User> matches = platformJdbc.query(
                SELECT_PLATFORM_USERS + " and lower(u.correo) = lower(?)",
                (row, rowNumber) -> toDomain(row),
                email);
        return matches.stream().findFirst();
    }

    public Optional<User> findById(Long id) {
        List<User> matches = platformJdbc.query(
                SELECT_PLATFORM_USERS + " and u.id_usuario = ?",
                (row, rowNumber) -> toDomain(row),
                id);
        return matches.stream().findFirst();
    }

    public boolean existsActiveByRole(Role role) {
        Long total = platformJdbc.queryForObject(EXISTS_ACTIVE_BY_ROLE, Long.class, role.name());
        return total != null && total > 0;
    }

    @Transactional
    public User save(User user) {
        if (user.id() == null) {
            Long id = platformJdbc.queryForObject(INSERT, Long.class,
                    user.name(), user.email(), user.passwordHash(), user.isActive(),
                    timestamp(user.emailVerifiedAt()), user.mustChangePassword());
            replaceRoles(id, user.roles());
            return findById(id).orElseThrow();
        }
        // The second factor columns are not written here: MfaJdbcAdapter owns them, so a
        // save of the identity cannot roll back an activation.
        platformJdbc.update(UPDATE,
                user.name(), user.email(), user.isActive(),
                timestamp(user.emailVerifiedAt()), user.mustChangePassword(), user.id());
        replaceRoles(user.id(), user.roles());
        return findById(user.id()).orElseThrow();
    }

    private void replaceRoles(Long userId, Set<Role> roles) {
        platformJdbc.update(DELETE_ROLES, userId);
        for (Role role : roles) {
            platformJdbc.update(INSERT_ROLE, userId, role.name());
        }
    }

    public void recordSuccessfulLogin(Long userId, java.time.Instant at) {
        platformJdbc.update(
                "update usuarios set ultimo_acceso_en = ? where id_usuario = ? and id_clinica is null",
                timestamp(at), userId);
    }

    private static java.sql.Timestamp timestamp(java.time.Instant instant) {
        return instant == null ? null : java.sql.Timestamp.from(instant);
    }

    private static User toDomain(java.sql.ResultSet row) throws java.sql.SQLException {
        java.sql.Timestamp activatedAt = row.getTimestamp(9);
        long lastStep = row.getLong(10);
        boolean noLastStep = row.wasNull();
        return new User(
                row.getLong(1),
                row.getString(2),
                row.getString(3),
                row.getString(4),
                rolesOf(row.getString(6)),
                row.getBoolean(5),
                null,
                row.getTimestamp(7) == null ? null : row.getTimestamp(7).toInstant(),
                row.getBytes(8),
                activatedAt == null ? null : activatedAt.toInstant(),
                noLastStep ? null : lastStep,
                row.getBoolean(12),
                row.getInt("version_sesion"));
    }

    private static Set<Role> rolesOf(String csv) {
        Set<Role> roles = EnumSet.noneOf(Role.class);
        if (csv != null && !csv.isBlank()) {
            for (String name : csv.split(",")) {
                roles.add(Role.valueOf(name));
            }
        }
        if (roles.isEmpty()) {
            throw new IllegalStateException("Platform user without roles");
        }
        return roles;
    }
}
