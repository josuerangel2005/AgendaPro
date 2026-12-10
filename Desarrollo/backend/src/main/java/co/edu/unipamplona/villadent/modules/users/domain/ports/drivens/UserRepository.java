package co.edu.unipamplona.villadent.modules.users.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface UserRepository {

    Optional<User> findByEmail(String email);

    Optional<User> findByClinicAndEmail(Long clinicId, String email);

    /** Email uniqueness inside the request clinic (AD4: unique per clinic). */
    boolean existsByClinicAndEmail(String email);

    Optional<User> findById(Long id);

    /**
     * Resolves one account under an explicit clinic, not the clinic of the request. The
     * reset link names its clinic; the public request may have resolved another one.
     */
    Optional<User> findByIdInClinic(Long clinicId, Long userId);

    /** Saves one account under an explicit clinic, for the same reason as the finder. */
    User saveInClinic(Long clinicId, User user);

    /**
     * The account of one clinic, or a platform account when {@code clinicId} is null.
     * Used by the second step of the login, which knows the clinic from the signed
     * challenge instead of from the host of the request.
     */
    Optional<User> findByClinicAndId(Long clinicId, Long id);

    /**
     * The auxiliary of a clinic that has not confirmed its address yet, the account the
     * platform panel's invitation resend belongs to. Empty when that clinic's auxiliary is
     * already verified or when it has none.
     */
    Optional<User> findPendingAssistant(Long clinicId);

    /** Whether the clinic has an auxiliary account at all, pending or verified. */
    boolean existsAssistant(Long clinicId);

    List<User> findAll();

    boolean existsActiveByRole(Role role);

    /** Whether the clinic has another active administrator besides this account. */
    boolean existsOtherActiveAdmin(Long userId);

    /** Replaces the roles of one account and revokes its current sessions. */
    User changeRoles(Long userId, Set<Role> roles);

    User save(User user);

    /**
     * RNF08: remembers the last successful sign-in. Only the moment is written, so the
     * rest of the account is never touched by this bookkeeping update.
     */
    void recordSuccessfulLogin(Long clinicId, Long userId, Instant at);
}
