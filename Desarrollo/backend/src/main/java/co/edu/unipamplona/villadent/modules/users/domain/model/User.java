package co.edu.unipamplona.villadent.modules.users.domain.model;

import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidUserDataException;
import java.time.Instant;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;

/**
 * Staff account. Never stores a raw password: only its BCrypt hash.
 *
 * <p>An account holds one or more roles; its effective permissions are the union of the
 * permissions granted to each role. The legacy {@link #role()} accessor returns the first
 * role in declaration order so old code keeps compiling while call sites migrate to
 * {@link #roles()} and {@link #hasRole(Role)}.
 *
 * <p>It carries the state of its email address: {@code emailVerifiedAt == null} means the
 * account was created while its clinic could deliver the confirmation link and its owner
 * has not opened it yet, so the account cannot sign in.
 *
 * <p>It also carries the state of its second factor: the shared secret, encrypted with
 * the credential key (never in clear text), the moment it became active and the last
 * TOTP step accepted for it. The factor is only active when the secret and the
 * activation moment are both present. Those three values are written by their own
 * adapter, not by {@code UserRepository#save}, so a use case that saves the identity of
 * an account can never roll them back by accident; here they are read-only state.
 */
public final class User {

    /**
     * Accounts verified by design (the bootstrap admin, the first auxiliary of a clinic
     * and the fixtures of rows that predate V22) have no real confirmation moment: the
     * migration stores {@code now()} for every row that exists, and the epoch is used for
     * the ones the application itself marks as already verified without knowing when. The
     * column only needs to be non-null to mean "verified".
     */
    private static final Instant UNKNOWN_VERIFICATION_MOMENT = Instant.EPOCH;

    private final Long id;
    private final String name;
    private final String email;
    private final String passwordHash;
    private final Set<Role> roles;
    private final boolean active;
    private final Long clinicId;
    private final Instant emailVerifiedAt;
    private final byte[] mfaSecretCiphertext;
    private final Instant mfaActivatedAt;
    private final Long mfaLastStep;
    private final boolean mustChangePassword;
    private final int sessionVersion;

    public User(Long id, String name, String email, String passwordHash, Role role, boolean active) {
        this(id, name, email, passwordHash, Set.of(role), active, null, UNKNOWN_VERIFICATION_MOMENT, null, null, null);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Set<Role> roles,
            boolean active) {
        this(id, name, email, passwordHash, roles, active, null, UNKNOWN_VERIFICATION_MOMENT, null, null, null);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Role role,
            boolean active,
            Long clinicId) {
        this(id, name, email, passwordHash, Set.of(role), active, clinicId, UNKNOWN_VERIFICATION_MOMENT, null, null, null);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Set<Role> roles,
            boolean active,
            Long clinicId) {
        this(id, name, email, passwordHash, roles, active, clinicId, UNKNOWN_VERIFICATION_MOMENT, null, null, null);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Role role,
            boolean active,
            Long clinicId,
            Instant emailVerifiedAt) {
        this(id, name, email, passwordHash, Set.of(role), active, clinicId, emailVerifiedAt, null, null, null);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Set<Role> roles,
            boolean active,
            Long clinicId,
            Instant emailVerifiedAt) {
        this(id, name, email, passwordHash, roles, active, clinicId, emailVerifiedAt, null, null, null);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Role role,
            boolean active,
            Long clinicId,
            Instant emailVerifiedAt,
            byte[] mfaSecretCiphertext,
            Instant mfaActivatedAt,
            Long mfaLastStep) {
        this(id, name, email, passwordHash, Set.of(role), active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, false);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Set<Role> roles,
            boolean active,
            Long clinicId,
            Instant emailVerifiedAt,
            byte[] mfaSecretCiphertext,
            Instant mfaActivatedAt,
            Long mfaLastStep) {
        this(id, name, email, passwordHash, roles, active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, false);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Role role,
            boolean active,
            Long clinicId,
            Instant emailVerifiedAt,
            byte[] mfaSecretCiphertext,
            Instant mfaActivatedAt,
            Long mfaLastStep,
            boolean mustChangePassword) {
        this(id, name, email, passwordHash, Set.of(role), active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, 0);
    }

    public User(
            Long id,
            String name,
            String email,
            String passwordHash,
            Set<Role> roles,
            boolean active,
            Long clinicId,
            Instant emailVerifiedAt,
            byte[] mfaSecretCiphertext,
            Instant mfaActivatedAt,
            Long mfaLastStep,
            boolean mustChangePassword) {
        this(id, name, email, passwordHash, roles, active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, 0);
    }

    public User(
            Long id, String name, String email, String passwordHash, Role role, boolean active,
            Long clinicId, Instant emailVerifiedAt, byte[] mfaSecretCiphertext,
            Instant mfaActivatedAt, Long mfaLastStep, boolean mustChangePassword, int sessionVersion) {
        this(id, name, email, passwordHash, Set.of(role), active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, sessionVersion);
    }

    public User(
            Long id, String name, String email, String passwordHash, Set<Role> roles, boolean active,
            Long clinicId, Instant emailVerifiedAt, byte[] mfaSecretCiphertext,
            Instant mfaActivatedAt, Long mfaLastStep, boolean mustChangePassword, int sessionVersion) {
        this.id = id;
        this.name = requireName(name);
        this.email = normalizeEmail(email);
        this.passwordHash = requirePasswordHash(passwordHash);
        this.roles = requireRoles(roles);
        this.active = active;
        this.clinicId = clinicId;
        this.emailVerifiedAt = emailVerifiedAt;
        this.mfaSecretCiphertext = mfaSecretCiphertext;
        this.mfaActivatedAt = mfaActivatedAt;
        this.mfaLastStep = mfaLastStep;
        this.mustChangePassword = mustChangePassword;
        this.sessionVersion = sessionVersion;
    }

    /** An account born verified: the clinic has no mailbox that could prove the address. */
    public static User create(String name, String email, String passwordHash, Role role) {
        return new User(null, name, email, passwordHash, Set.of(role), true, null, UNKNOWN_VERIFICATION_MOMENT);
    }

    public static User create(String name, String email, String passwordHash, Set<Role> roles) {
        return new User(null, name, email, passwordHash, roles, true, null, UNKNOWN_VERIFICATION_MOMENT);
    }

    public static User create(String name, String email, String passwordHash, Role role, Long clinicId) {
        return new User(null, name, email, passwordHash, Set.of(role), true, clinicId, UNKNOWN_VERIFICATION_MOMENT);
    }

    public static User create(String name, String email, String passwordHash, Set<Role> roles, Long clinicId) {
        return new User(null, name, email, passwordHash, roles, true, clinicId, UNKNOWN_VERIFICATION_MOMENT);
    }

    /**
     * An account verified by design, with the moment stated by the caller. The bootstrap
     * and the provisioning of a clinic use it so the exemption is visible here and not as
     * a condition scattered over the use cases.
     */
    public static User createVerified(
            String name,
            String email,
            String passwordHash,
            Role role,
            Long clinicId,
            Instant verifiedAt) {
        return new User(null, name, email, passwordHash, Set.of(role), true, clinicId,
                Objects.requireNonNull(verifiedAt, "verifiedAt is required"));
    }

    public static User createVerified(
            String name,
            String email,
            String passwordHash,
            Set<Role> roles,
            Long clinicId,
            Instant verifiedAt) {
        return new User(null, name, email, passwordHash, roles, true, clinicId,
                Objects.requireNonNull(verifiedAt, "verifiedAt is required"));
    }

    /** An account that must confirm its address before signing in. */
    public static User createPending(
            String name, String email, String passwordHash, Role role, Long clinicId) {
        return new User(null, name, email, passwordHash, Set.of(role), true, clinicId, null);
    }

    public static User createPending(
            String name, String email, String passwordHash, Set<Role> roles, Long clinicId) {
        return new User(null, name, email, passwordHash, roles, true, clinicId, null);
    }

    public User changeActive(boolean active) {
        return new User(id, name, email, passwordHash, roles, active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, sessionVersion);
    }

    public User changeIdentity(String name, String email) {
        return new User(id, name, email, passwordHash, roles, active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, sessionVersion);
    }

    /**
     * The address changed, so the new one is unproven: the account goes back to pending and
     * cannot sign in until its owner confirms it, exactly like a new account.
     */
    public User markEmailPending() {
        return new User(id, name, email, passwordHash, roles, active, clinicId, null,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, sessionVersion);
    }

    public User markEmailVerified(Instant verifiedAt) {
        return new User(id, name, email, passwordHash, roles, active, clinicId,
                Objects.requireNonNull(verifiedAt, "verifiedAt is required"),
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, sessionVersion);
    }

    /**
     * A new password, chosen by the owner or set through a reset link. It clears the
     * temporary flag: the account is no longer forced to change anything. The second
     * factor is preserved on purpose: changing the password never weakens the login.
     */
    public User changePassword(String newPasswordHash, int newSessionVersion) {
        return new User(id, name, email, requirePasswordHash(newPasswordHash), roles, active,
                clinicId, emailVerifiedAt, mfaSecretCiphertext, mfaActivatedAt, mfaLastStep,
                false, newSessionVersion);
    }

    /** Marks a platform-issued temporary password: login works, nothing else does. */
    public User requirePasswordChange() {
        return new User(id, name, email, passwordHash, roles, active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, true, sessionVersion);
    }

    /** Replaces the account roles while preserving every other piece of identity. */
    public User withRoles(Set<Role> newRoles) {
        return new User(id, name, email, passwordHash, newRoles, active, clinicId, emailVerifiedAt,
                mfaSecretCiphertext, mfaActivatedAt, mfaLastStep, mustChangePassword, sessionVersion);
    }

    public static String normalizeEmail(String email) {
        if (email == null || email.isBlank() || !email.contains("@")) {
            throw new InvalidUserDataException("El correo del usuario no es válido.");
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String requireName(String name) {
        if (name == null || name.isBlank()) {
            throw new InvalidUserDataException("El nombre del usuario es obligatorio.");
        }
        return name.trim();
    }

    private static String requirePasswordHash(String passwordHash) {
        if (passwordHash == null || passwordHash.isBlank()) {
            throw new InvalidUserDataException("La contraseña del usuario es obligatoria.");
        }
        return passwordHash;
    }

    private static Set<Role> requireRoles(Set<Role> roles) {
        if (roles == null || roles.isEmpty()) {
            throw new InvalidUserDataException("El usuario debe tener al menos un rol.");
        }
        EnumSet<Role> copy = EnumSet.noneOf(Role.class);
        for (Role role : roles) {
            copy.add(Objects.requireNonNull(role, "role is required"));
        }
        return Collections.unmodifiableSet(copy);
    }

    public Long id() {
        return id;
    }

    public String name() {
        return name;
    }

    public String email() {
        return email;
    }

    public String passwordHash() {
        return passwordHash;
    }

    /** All roles held by the account; never empty. */
    public Set<Role> roles() {
        return roles;
    }

    /**
     * The first role in declaration order. Kept for the call sites that still need one
     * representative role; new authorization code must use {@link #roles()} or
     * {@link #hasRole(Role)}.
     */
    public Role role() {
        return roles.iterator().next();
    }

    public boolean hasRole(Role role) {
        return roles.contains(role);
    }

    public boolean hasAnyRole(Collection<Role> candidates) {
        for (Role role : candidates) {
            if (roles.contains(role)) {
                return true;
            }
        }
        return false;
    }

    public boolean isActive() {
        return active;
    }

    public Long clinicId() {
        return clinicId;
    }

    /** The moment the address was proven, or null while the account is still pending. */
    public Instant emailVerifiedAt() {
        return emailVerifiedAt;
    }

    public boolean isEmailVerified() {
        return emailVerifiedAt != null;
    }

    /** The TOTP secret encrypted with the credential key; null when there is no factor. */
    public byte[] mfaSecretCiphertext() {
        return mfaSecretCiphertext;
    }

    /** The moment the second factor started being required, or null while it is only configured. */
    public Instant mfaActivatedAt() {
        return mfaActivatedAt;
    }

    /** The last RFC 6238 step accepted for this account; null before its first code. */
    public Long mfaLastStep() {
        return mfaLastStep;
    }

    /**
     * True while the account carries a temporary password handed out by the platform: the
     * login works, but every other API call asks to change it first.
     */
    public boolean mustChangePassword() {
        return mustChangePassword;
    }

    public int sessionVersion() {
        return sessionVersion;
    }

    public boolean hasMfaSecret() {
        return mfaSecretCiphertext != null && mfaSecretCiphertext.length > 0;
    }

    /** Configured <em>and</em> proven once: from now on the login always asks for a code. */
    public boolean isMfaActive() {
        return hasMfaSecret() && mfaActivatedAt != null;
    }
}
