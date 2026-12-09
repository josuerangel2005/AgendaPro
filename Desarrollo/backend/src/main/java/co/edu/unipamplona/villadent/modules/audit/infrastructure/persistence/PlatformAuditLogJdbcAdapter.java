package co.edu.unipamplona.villadent.modules.audit.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.audit.domain.model.ActorType;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.model.PlatformAuditEntry;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.PlatformAuditLog;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

@Repository
public class PlatformAuditLogJdbcAdapter implements PlatformAuditLog {

    private static final String INSERT = """
            insert into auditoria_plataforma
                (ocurrido_en, tipo_actor, id_usuario, nombre_usuario, roles, accion,
                 tipo_objetivo, id_objetivo, id_clinica_objetivo, slug_clinica_objetivo, ip)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private static final String SELECT = """
            select id_auditoria, ocurrido_en, tipo_actor, id_usuario, nombre_usuario, roles,
                   accion, tipo_objetivo, id_objetivo, ip, id_clinica_objetivo, slug_clinica_objetivo
            from auditoria_plataforma where 1 = 1
            """;

    private static final String COUNT = "select count(*) from auditoria_plataforma where 1 = 1";
    private static final String ORDER = " order by ocurrido_en desc, id_auditoria desc";

    private final JdbcTemplate jdbc;

    public PlatformAuditLogJdbcAdapter(@Qualifier("platformJdbcTemplate") JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void record(PlatformAuditEntry entry) {
        jdbc.update(INSERT,
                OffsetDateTime.ofInstant(entry.occurredAt(), ZoneOffset.UTC),
                entry.actorType().name(),
                entry.userId(),
                entry.userName(),
                joinRoles(entry.roles()),
                entry.action().code(),
                entry.targetType().name(),
                entry.targetId(),
                entry.targetClinicId(),
                entry.targetClinicSlug(),
                entry.ip());
    }

    @Override
    public AuditPage search(AuditQuery query) {
        List<Object> args = new ArrayList<>();
        String where = where(query, args);

        Long total = jdbc.queryForObject(COUNT + where, Long.class, args.toArray());
        long totalElements = total == null ? 0 : total;

        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(query.size());
        pageArgs.add((long) query.page() * query.size());
        List<AuditRecord> items = jdbc.query(
                SELECT + where + ORDER + " limit ? offset ?",
                (rs, rowNum) -> map(rs),
                pageArgs.toArray());
        int totalPages = query.size() <= 0 ? 0 : (int) ((totalElements + query.size() - 1) / query.size());
        return new AuditPage(items, query.page(), query.size(), totalElements, totalPages);
    }

    @Override
    public List<AuditRecord> findAll(AuditQuery query) {
        List<Object> args = new ArrayList<>();
        String where = where(query, args);
        return jdbc.query(SELECT + where + ORDER, (rs, rowNum) -> map(rs), args.toArray());
    }

    private String where(AuditQuery query, List<Object> args) {
        StringBuilder where = new StringBuilder();
        if (query.from() != null) {
            where.append(" and ocurrido_en >= ?");
            args.add(OffsetDateTime.ofInstant(query.from(), ZoneOffset.UTC));
        }
        if (query.to() != null) {
            where.append(" and ocurrido_en < ?");
            args.add(OffsetDateTime.ofInstant(query.to(), ZoneOffset.UTC));
        }
        if (query.userId() != null) {
            where.append(" and id_usuario = ?");
            args.add(query.userId());
        }
        if (query.action() != null && !query.action().isBlank()) {
            where.append(" and accion = ?");
            args.add(query.action());
        }
        return where.toString();
    }

    private AuditRecord map(ResultSet rs) throws SQLException {
        Instant occurredAt = rs.getObject("ocurrido_en", OffsetDateTime.class).toInstant();
        return new AuditRecord(
                rs.getLong("id_auditoria"),
                occurredAt,
                ActorType.valueOf(rs.getString("tipo_actor")),
                (Long) rs.getObject("id_usuario"),
                rs.getString("nombre_usuario"),
                splitRoles(rs.getString("roles")),
                AuditAction.fromCode(rs.getString("accion")).orElseThrow(),
                AuditTargetType.valueOf(rs.getString("tipo_objetivo")),
                rs.getString("id_objetivo"),
                rs.getString("ip"),
                (Long) rs.getObject("id_clinica_objetivo"),
                rs.getString("slug_clinica_objetivo"));
    }

    private static List<String> splitRoles(String roles) {
        if (roles == null || roles.isBlank()) {
            return List.of();
        }
        return List.of(roles.split(","));
    }

    private static String joinRoles(List<String> roles) {
        return roles == null || roles.isEmpty() ? null : String.join(",", roles);
    }
}
