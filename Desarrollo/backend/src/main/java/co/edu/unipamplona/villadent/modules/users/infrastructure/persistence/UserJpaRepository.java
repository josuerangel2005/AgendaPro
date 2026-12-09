package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserJpaRepository extends JpaRepository<UserJpaEntity, Long> {

    /** Platform accounts only ({@code id_clinica IS NULL}). */
    Optional<UserJpaEntity> findByClinicIdIsNullAndEmailIgnoreCase(String email);

    Optional<UserJpaEntity> findByClinicIdAndEmailIgnoreCase(Long clinicId, String email);

    Optional<UserJpaEntity> findByIdAndClinicId(Long id, Long clinicId);

    /**
     * The auxiliary of a clinic that still has to confirm its address. The platform panel's
     * resend resolves the account from the clinic, oldest account first, so it never needs an
     * account id from the caller.
     */
    Optional<UserJpaEntity> findFirstByClinicIdAndRoles_IdAndEmailVerifiedAtIsNullOrderByIdAsc(
            Long clinicId, Long roleId);

    boolean existsByClinicIdAndRoles_Id(Long clinicId, Long roleId);

    List<UserJpaEntity> findAllByClinicId(Long clinicId);

    boolean existsByRoles_IdAndActiveTrue(Long roleId);

    boolean existsByClinicIdAndRoles_IdAndActiveTrueAndIdNot(Long clinicId, Long roleId, Long id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update UserJpaEntity u set u.sessionVersion = u.sessionVersion + 1 where u.id = :id")
    int bumpSessionVersion(@Param("id") Long id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update UserJpaEntity u set u.lastLoginAt = :at where u.id = :id")
    int recordLastLogin(@Param("id") Long id, @Param("at") java.time.Instant at);
}
