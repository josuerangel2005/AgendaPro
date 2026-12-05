package co.edu.unipamplona.villadent.modules.users.infrastructure.persistence;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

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
}
