package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicDaySchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicShift;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.OnboardingChecklistRepository;
import java.util.HashSet;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Reads the four first-step flags from the clinic's own rows. It uses the clinic pool (row
 * level security) and always names the clinic explicitly.
 */
@Repository
public class OnboardingChecklistJdbcAdapter implements OnboardingChecklistRepository {

    private final JdbcTemplate jdbc;
    private final Set<String> defaultShifts;

    public OnboardingChecklistJdbcAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        this.defaultShifts = defaultShifts();
    }

    @Override
    public boolean scheduleCustomized(long clinicId) {
        return jdbc.query("""
                select dia_semana, nombre_turno, hora_inicio, hora_fin
                  from horarios_clinica
                 where id_clinica = ? and activo
                """,
                (row, rowNumber) -> key(
                        row.getInt("dia_semana"),
                        row.getString("nombre_turno"),
                        row.getTime("hora_inicio").toLocalTime().toString(),
                        row.getTime("hora_fin").toLocalTime().toString()),
                clinicId).stream().anyMatch(shift -> !defaultShifts.contains(shift));
    }

    @Override
    public boolean hasProcedures(long clinicId) {
        return exists("select exists (select 1 from procedimientos where id_clinica = ? and activo)",
                clinicId);
    }

    @Override
    public boolean hasDentists(long clinicId) {
        return exists("select exists (select 1 from odontologos where id_clinica = ? and activo)",
                clinicId);
    }

    @Override
    public boolean hasWhatsapp(long clinicId) {
        return exists("select exists (select 1 from credenciales_whatsapp where id_clinica = ?)",
                clinicId);
    }

    private boolean exists(String sql, long clinicId) {
        Boolean exists = jdbc.queryForObject(sql, Boolean.class, clinicId);
        return Boolean.TRUE.equals(exists);
    }

    private static Set<String> defaultShifts() {
        Set<String> keys = new HashSet<>();
        for (ClinicDaySchedule day : ClinicSchedule.platformDefault().days()) {
            for (ClinicShift shift : day.shifts()) {
                keys.add(key(day.dayOfWeek(), shift.name(), shift.start().toString(),
                        shift.end().toString()));
            }
        }
        return keys;
    }

    private static String key(int dayOfWeek, String shiftName, String start, String end) {
        return dayOfWeek + "|" + shiftName + "|" + start + "|" + end;
    }
}
