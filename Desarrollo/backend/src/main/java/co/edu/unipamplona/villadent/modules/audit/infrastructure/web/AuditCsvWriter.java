package co.edu.unipamplona.villadent.modules.audit.infrastructure.web;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;

import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;

/** CSV del registro de auditoría, en el estilo de los reportes existentes. */
public final class AuditCsvWriter {

    private static final DateTimeFormatter TIMESTAMP =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneOffset.UTC);

    private AuditCsvWriter() {
    }

    public static String write(List<AuditRecord> records) {
        StringBuilder csv = new StringBuilder();
        line(csv, "Fecha y hora", "Actor", "Usuario", "Roles", "Acción", "Objetivo", "Identificador", "IP");
        for (AuditRecord record : records) {
            line(csv,
                    TIMESTAMP.format(record.occurredAt()),
                    value(record.actorType().name()),
                    value(record.userName()),
                    value(String.join(" | ", record.roles())),
                    value(record.action().label()),
                    value(record.targetType().name()),
                    value(record.targetId()),
                    value(record.ip()));
        }
        return csv.toString();
    }

    private static String value(String value) {
        return value == null ? "" : value;
    }

    private static void line(StringBuilder csv, String... values) {
        for (int i = 0; i < values.length; i++) {
            if (i > 0) {
                csv.append(',');
            }
            csv.append(cell(values[i]));
        }
        csv.append('\n');
    }

    /** RFC 4180 quoting, plus a leading apostrophe so spreadsheets never evaluate a value as a formula. */
    private static String cell(String value) {
        String safe = !value.isEmpty() && "=+-@\t\r".indexOf(value.charAt(0)) >= 0 ? "'" + value : value;
        if (safe.equals(value) && safe.chars().noneMatch(c -> c == ',' || c == '"' || c == '\n' || c == '\r')) {
            return safe;
        }
        return '"' + safe.replace("\"", "\"\"") + '"';
    }
}
