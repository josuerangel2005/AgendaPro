package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ClinicaJpaRepository extends JpaRepository<ClinicaJpaEntity, Long> {

    Optional<ClinicaJpaEntity> findBySlugAndDeletedAtIsNull(String slug);

    Optional<ClinicaJpaEntity> findByIdAndDeletedAtIsNull(Long id);

    /** Row lock used by the plan limits; released when the current transaction ends. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ClinicaJpaEntity c where c.id = :id and c.deletedAt is null")
    Optional<ClinicaJpaEntity> findWithLockByIdAndDeletedAtIsNull(@Param("id") Long id);

    @Query(value = """
            SELECT c.*
              FROM clinicas c
              JOIN dominios_clinica d ON d.id_clinica = c.id_clinica
             WHERE d.dominio = :domain
               AND d.verificado = TRUE
               AND d.liberado_en IS NULL
               AND c.activa = TRUE
               AND c.eliminada_en IS NULL
            """, nativeQuery = true)
    Optional<ClinicaJpaEntity> findByVerifiedDomain(@Param("domain") String domain);

    @Query(value = """
            SELECT d.dominio
              FROM dominios_clinica d
              JOIN clinicas c ON c.id_clinica = d.id_clinica
             WHERE d.verificado = TRUE
               AND d.liberado_en IS NULL
               AND c.activa = TRUE
               AND c.eliminada_en IS NULL
            """, nativeQuery = true)
    List<String> findVerifiedDomains();

    /**
     * Whether the host is a known clinic domain, released or not. A released host must
     * not fall through to the default clinic: it stays known and unanswered until a
     * clinic claims and verifies it again.
     */
    @Query(value = "SELECT EXISTS (SELECT 1 FROM dominios_clinica WHERE dominio = :domain)", nativeQuery = true)
    boolean domainExists(@Param("domain") String domain);

    @Query(value = """
            SELECT d.dominio
              FROM dominios_clinica d
              JOIN clinicas c ON c.id_clinica = d.id_clinica
             WHERE d.id_clinica = :clinicId
               AND d.verificado = TRUE
               AND d.liberado_en IS NULL
               AND c.activa = TRUE
               AND c.eliminada_en IS NULL
             ORDER BY d.dominio
             LIMIT 1
            """, nativeQuery = true)
    Optional<String> findPrimaryVerifiedDomain(@Param("clinicId") Long clinicId);

    List<ClinicaJpaEntity> findByActiveTrueOrderByIdAsc();
}
