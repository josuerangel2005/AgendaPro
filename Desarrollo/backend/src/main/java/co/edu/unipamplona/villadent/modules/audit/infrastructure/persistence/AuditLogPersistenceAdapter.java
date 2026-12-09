package co.edu.unipamplona.villadent.modules.audit.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditEntry;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditPage;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditQuery;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditRecord;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditLog;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public class AuditLogPersistenceAdapter implements AuditLog {

    private static final String BASE_QUERY = "select e from AuditEntryJpaEntity e where 1 = 1";
    private static final String COUNT_QUERY = "select count(e) from AuditEntryJpaEntity e where 1 = 1";
    private static final String ORDER = " order by e.occurredAt desc, e.id desc";

    @PersistenceContext
    private EntityManager entityManager;

    private final AuditEntryPersistenceMapper mapper;

    public AuditLogPersistenceAdapter(AuditEntryPersistenceMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public void record(AuditEntry entry) {
        entityManager.persist(mapper.toEntity(entry));
    }

    @Override
    public AuditPage search(AuditQuery query) {
        String where = where(query);
        TypedQuery<AuditEntryJpaEntity> rows = entityManager.createQuery(
                BASE_QUERY + where + ORDER, AuditEntryJpaEntity.class);
        bind(rows, query);
        rows.setFirstResult(query.page() * query.size());
        rows.setMaxResults(query.size());

        TypedQuery<Long> count = entityManager.createQuery(COUNT_QUERY + where, Long.class);
        bind(count, query);
        long total = count.getSingleResult();
        int totalPages = query.size() <= 0 ? 0 : (int) ((total + query.size() - 1) / query.size());

        List<AuditRecord> items = rows.getResultList().stream()
                .map(mapper::toDomain)
                .toList();
        return new AuditPage(items, query.page(), query.size(), total, totalPages);
    }

    @Override
    public List<AuditRecord> findAll(AuditQuery query) {
        TypedQuery<AuditEntryJpaEntity> rows = entityManager.createQuery(
                BASE_QUERY + where(query) + ORDER, AuditEntryJpaEntity.class);
        bind(rows, query);
        return rows.getResultList().stream()
                .map(mapper::toDomain)
                .toList();
    }

    private String where(AuditQuery query) {
        StringBuilder where = new StringBuilder();
        if (query.from() != null) {
            where.append(" and e.occurredAt >= :from");
        }
        if (query.to() != null) {
            where.append(" and e.occurredAt < :to");
        }
        if (query.userId() != null) {
            where.append(" and e.userId = :userId");
        }
        if (query.action() != null && !query.action().isBlank()) {
            where.append(" and e.action = :action");
        }
        return where.toString();
    }

    private void bind(TypedQuery<?> typedQuery, AuditQuery query) {
        if (query.from() != null) {
            typedQuery.setParameter("from", query.from());
        }
        if (query.to() != null) {
            typedQuery.setParameter("to", query.to());
        }
        if (query.userId() != null) {
            typedQuery.setParameter("userId", query.userId());
        }
        if (query.action() != null && !query.action().isBlank()) {
            typedQuery.setParameter("action", query.action());
        }
    }
}
