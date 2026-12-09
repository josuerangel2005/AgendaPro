package co.edu.unipamplona.villadent.modules.appointments.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ManageTokenGenerator;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Resolves the clinic of a manage link directly from the appointment row before
 * the transactional use case starts. It must run before any Hibernate session is
 * opened for the request: the session fixes its tenant on first use, so setting
 * the clinic later would leave the session bound to the fallback clinic.
 *
 * <p>The lookup is a plain JDBC query by token hash without a tenant filter, which
 * is exactly what spec AD3 requires for the manage link; it runs on the platform
 * pool because the application role cannot see another clinic's rows.
 */
@Component
public class ManagedAppointmentClinicResolver {

    private static final String CLINIC_BY_TOKEN = """
            SELECT c.id_clinica, c.activa
              FROM citas a
              JOIN clinicas c ON c.id_clinica = a.id_clinica
             WHERE a.token_gestion_hash = ? OR a.token_confirmacion_hash = ?
            """;

    private final JdbcTemplate jdbc;
    private final ManageTokenGenerator tokenGenerator;

    public ManagedAppointmentClinicResolver(
            @Qualifier("platformJdbcTemplate") JdbcTemplate jdbc,
            ManageTokenGenerator tokenGenerator) {
        this.jdbc = jdbc;
        this.tokenGenerator = tokenGenerator;
    }

    /** @return the clinic that owns the appointment, or 404 when the token is unknown. */
    public long requireClinic(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new NotFoundException("No se encontró la cita.");
        }
        List<ClinicRow> clinics = jdbc.query(
                CLINIC_BY_TOKEN,
                (row, rowNumber) -> new ClinicRow(row.getLong("id_clinica"), row.getBoolean("activa")),
                tokenGenerator.hash(rawToken), tokenGenerator.hash(rawToken));
        if (clinics.isEmpty()) {
            throw new NotFoundException("No se encontró la cita.");
        }
        ClinicRow clinic = clinics.get(0);
        if (!clinic.active()) {
            throw new ClinicNotFoundException();
        }
        return clinic.id();
    }

    private record ClinicRow(long id, boolean active) {
    }
}
