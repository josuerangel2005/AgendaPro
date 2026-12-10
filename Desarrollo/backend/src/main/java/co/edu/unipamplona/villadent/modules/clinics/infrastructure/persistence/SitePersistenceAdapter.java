package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteDraftConflictException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteDefaultDocument;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteVersion;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteVersionRepository;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Stores the site document as two jsonb columns. The draft update carries the expected version in
 * its WHERE clause, so concurrent saves are resolved by the database instead of by the API.
 *
 * <p>Every publish also stores an immutable copy in {@code sitio_clinica_version}, inside the same
 * transaction, so the public page and the history never diverge.
 */
@Repository
public class SitePersistenceAdapter implements SiteRepository, SiteVersionRepository {

    private static final Logger LOG = LoggerFactory.getLogger(SitePersistenceAdapter.class);

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    public SitePersistenceAdapter(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    @Override
    public SiteSnapshot findSnapshot(long clinicId) {
        List<SiteSnapshot> snapshots =
                jdbcTemplate.query(
                        """
                        SELECT borrador, publicado, version_borrador, publicado_en
                        FROM sitio_clinica
                        WHERE id_clinica = ?
                        """,
                        (resultSet, rowNum) -> toSnapshot(resultSet),
                        clinicId);
        if (snapshots.isEmpty()) {
            SiteContent defaultContent = SiteDefaultDocument.defaultContent();
            return new SiteSnapshot(defaultContent, defaultContent, 1, false, null);
        }
        return snapshots.get(0);
    }

    @Override
    public SiteContent findPublishedOrDefault(long clinicId) {
        return findSnapshot(clinicId).published();
    }

    @Override
    public void saveDraft(long clinicId, SiteContent content, int expectedVersion) {
        String draftJson = serialize(content);
        int updated =
                jdbcTemplate.update(
                        """
                        UPDATE sitio_clinica
                        SET borrador = CAST(? AS jsonb),
                            version_borrador = version_borrador + 1,
                            actualizado_en = now()
                        WHERE id_clinica = ? AND version_borrador = ?
                        """,
                        draftJson,
                        clinicId,
                        expectedVersion);
        if (updated > 0) {
            return;
        }
        // A first save can only create version 1. Any other expected version means the client is
        // not aware of the real draft, so it must reload instead of guessing a new version.
        if (expectedVersion != 1) {
            throw new SiteDraftConflictException();
        }
        String defaultJson = serialize(SiteDefaultDocument.defaultContent());
        int inserted =
                jdbcTemplate.update(
                        """
                        INSERT INTO sitio_clinica
                            (id_clinica, borrador, publicado, version_borrador, actualizado_en)
                        VALUES (?, CAST(? AS jsonb), CAST(? AS jsonb), ?, now())
                        ON CONFLICT (id_clinica) DO NOTHING
                        """,
                        clinicId,
                        draftJson,
                        defaultJson,
                        expectedVersion + 1);
        if (inserted == 0) {
            throw new SiteDraftConflictException();
        }
    }

    @Override
    public void publish(long clinicId, SiteContent draft) {
        String draftJson = serialize(draft);
        int updated =
                jdbcTemplate.update(
                        """
                        UPDATE sitio_clinica
                        SET publicado = CAST(? AS jsonb),
                            publicado_en = now(),
                            actualizado_en = now()
                        WHERE id_clinica = ?
                        """,
                        draftJson,
                        clinicId);
        if (updated > 0) {
            return;
        }
        String defaultJson = serialize(SiteDefaultDocument.defaultContent());
        jdbcTemplate.update(
                """
                INSERT INTO sitio_clinica
                    (id_clinica, borrador, publicado, version_borrador, publicado_en, actualizado_en)
                VALUES (?, CAST(? AS jsonb), CAST(? AS jsonb), 1, now(), now())
                ON CONFLICT (id_clinica) DO NOTHING
                """,
                clinicId,
                defaultJson,
                draftJson);
    }

    @Override
    public void discardDraft(long clinicId) {
        jdbcTemplate.update(
                """
                UPDATE sitio_clinica
                SET borrador = publicado,
                    version_borrador = version_borrador + 1,
                    actualizado_en = now()
                WHERE id_clinica = ?
                """,
                clinicId);
    }

    @Override
    public void restoreDraft(long clinicId, SiteContent content) {
        jdbcTemplate.update(
                """
                UPDATE sitio_clinica
                SET borrador = CAST(? AS jsonb),
                    version_borrador = version_borrador + 1,
                    actualizado_en = now()
                WHERE id_clinica = ?
                """,
                serialize(content),
                clinicId);
    }

    @Override
    public List<SiteVersion> findVersions(long clinicId) {
        return jdbcTemplate.query(
                """
                SELECT v.id, v.nota, v.publicado_en, u.nombre AS publicado_por
                FROM sitio_clinica_version v
                LEFT JOIN usuarios u ON u.id_usuario = v.publicado_por
                WHERE v.id_clinica = ?
                ORDER BY v.publicado_en DESC, v.id DESC
                LIMIT 50
                """,
                (resultSet, rowNum) -> new SiteVersion(
                        resultSet.getLong("id"),
                        resultSet.getString("nota"),
                        resultSet.getTimestamp("publicado_en").toInstant(),
                        resultSet.getString("publicado_por")),
                clinicId);
    }

    @Override
    public Optional<SiteContent> findVersionContent(long clinicId, long versionId) {
        List<String> contents =
                jdbcTemplate.query(
                        "SELECT contenido FROM sitio_clinica_version WHERE id_clinica = ? AND id = ?",
                        (resultSet, rowNum) -> resultSet.getString("contenido"),
                        clinicId,
                        versionId);
        if (contents.isEmpty()) {
            return Optional.empty();
        }
        return Optional.ofNullable(deserialize(contents.get(0)));
    }

    @Override
    public void recordVersion(long clinicId, SiteContent content, String note, Long publishedBy) {
        jdbcTemplate.update(
                """
                INSERT INTO sitio_clinica_version
                    (id_clinica, contenido, nota, publicado_en, publicado_por)
                VALUES (?, CAST(? AS jsonb), ?, now(), ?)
                """,
                clinicId,
                serialize(content),
                note,
                publishedBy);
    }

    private SiteSnapshot toSnapshot(ResultSet resultSet) throws SQLException {
        SiteContent draft = deserialize(resultSet.getString("borrador"));
        SiteContent published = deserialize(resultSet.getString("publicado"));
        SiteContent effectiveDraft = draft != null ? draft : SiteDefaultDocument.defaultContent();
        SiteContent effectivePublished =
                published != null ? published : SiteDefaultDocument.defaultContent();
        Instant publishedAt = null;
        java.sql.Timestamp timestamp = resultSet.getTimestamp("publicado_en");
        if (timestamp != null) {
            publishedAt = timestamp.toInstant();
        }
        int version = resultSet.getInt("version_borrador");
        boolean hasUnpublishedChanges = !Objects.equals(effectiveDraft, effectivePublished);
        return new SiteSnapshot(
                effectiveDraft, effectivePublished, version, hasUnpublishedChanges, publishedAt);
    }

    private String serialize(SiteContent content) {
        try {
            return objectMapper.writeValueAsString(content);
        } catch (JacksonException exception) {
            throw new IllegalStateException("No se pudo serializar el sitio de la clínica.", exception);
        }
    }

    private SiteContent deserialize(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, SiteContent.class);
        } catch (JacksonException exception) {
            // A stored document can be malformed (manual edit, older schema). Never break the
            // public page: fall back to the default document and record the problem.
            LOG.warn("No se pudo leer el sitio almacenado de la clínica; se usa el documento por defecto.", exception);
            return null;
        }
    }
}
