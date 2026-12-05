package co.edu.unipamplona.villadent.modules.users.infrastructure.config;

import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Gives every clinic that predates the multi-role model an ADMIN account.
 *
 * <p>The account uses a deterministic placeholder email and a password nobody knows,
 * so it cannot be signed into until a platform administrator resets it and hands the
 * temporary password to the owner. The account is born verified and flagged
 * {@code debe_cambiar_password}, exactly like any other temporary-password account.
 */
@Component
public class OwnerBackfillRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(OwnerBackfillRunner.class);
    private static final String ADMIN = "ADMIN";

    private final JdbcTemplate platformJdbc;
    private final PasswordHasher passwordHasher;
    private final boolean enabled;

    public OwnerBackfillRunner(
            @Qualifier("platformJdbcTemplate") JdbcTemplate platformJdbc,
            PasswordHasher passwordHasher,
            @Value("${app.owner-backfill.enabled:true}") boolean enabled) {
        this.platformJdbc = platformJdbc;
        this.passwordHasher = passwordHasher;
        this.enabled = enabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            log.info("Owner backfill disabled.");
            return;
        }
        List<ClinicOwner> clinics = platformJdbc.query(
                """
                select c.id_clinica, c.nombre
                from clinicas c
                where not exists (
                    select 1
                    from usuarios u
                    join usuario_roles ur on ur.id_usuario = u.id_usuario
                    join roles r on r.id_rol = ur.id_rol
                    where u.id_clinica = c.id_clinica and r.nombre_rol = ?
                )
                order by c.id_clinica
                """,
                (rs, rowNum) -> new ClinicOwner(rs.getLong("id_clinica"), rs.getString("nombre")),
                ADMIN);
        for (ClinicOwner clinic : clinics) {
            createOwner(clinic);
        }
    }

    private void createOwner(ClinicOwner clinic) {
        String email = "dueno+" + clinic.id() + "@villadent.co";
        Integer existing = platformJdbc.queryForObject(
                "select count(*) from usuarios where id_clinica = ? and lower(correo) = lower(?)",
                Integer.class, clinic.id(), email);
        if (existing != null && existing > 0) {
            log.warn("Owner backfill skipped for clinic {}: {} already exists.", clinic.id(), email);
            return;
        }
        Long userId;
        try {
            userId = platformJdbc.queryForObject(
                """
                insert into usuarios
                    (nombre, correo, password_hash, activo, id_clinica,
                     correo_verificado_en, debe_cambiar_password)
                values (?, ?, ?, true, ?, now(), true)
                returning id_usuario
                """,
                Long.class,
                "Dueño " + clinic.name(),
                email,
                passwordHasher.hash(UUID.randomUUID().toString()),
                clinic.id());
        } catch (DuplicateKeyException raced) {
            log.warn("Owner backfill skipped for clinic {}: another instance created it.", clinic.id());
            return;
        }
        platformJdbc.update(
                "insert into usuario_roles (id_usuario, id_rol) "
                        + "values (?, (select id_rol from roles where nombre_rol = ?))",
                userId, ADMIN);
        log.info("Owner backfill created {} for clinic {}; reset its password from the platform panel.",
                email, clinic.id());
    }

    private record ClinicOwner(long id, String name) {
    }
}
