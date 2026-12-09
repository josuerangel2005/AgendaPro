package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import co.edu.unipamplona.villadent.modules.audit.domain.model.ActorType;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class AuditCsvWriterTest {

    @Test
    @DisplayName("CP-RF17-04: el CSV escapa comas, comillas y fórmulas en los valores")
    void quotesSpecialCharactersAndNeutralisesFormulas() {
        String csv = AuditCsvWriter.write(List.of(
                record("Pérez, \"Juan\""),
                record("=HYPERLINK(\"x\")")));

        String[] lines = csv.split("\n");
        assertThat(lines).hasSize(3);
        assertThat(lines[1]).contains(",\"Pérez, \"\"Juan\"\"\",");
        assertThat(lines[2]).contains(",\"'=HYPERLINK(\"\"x\"\")\",");
        assertThat(lines[1]).startsWith("2026-12-09 10:00:00,STAFF,");
    }

    private static AuditRecord record(String userName) {
        return new AuditRecord(1L, Instant.parse("2026-12-09T10:00:00Z"), ActorType.STAFF, 7L, userName,
                List.of("ADMIN"), AuditAction.CREAR_CITA, AuditTargetType.values()[0], "42", "10.0.0.1",
                null, null);
    }
}
