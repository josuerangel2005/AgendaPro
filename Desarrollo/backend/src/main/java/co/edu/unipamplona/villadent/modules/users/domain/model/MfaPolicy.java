package co.edu.unipamplona.villadent.modules.users.domain.model;

import java.util.EnumSet;
import java.util.Set;

/**
 * Who is asked for the second factor after the password.
 *
 * <p>Two independent rules, and the difference between them is what keeps everybody
 * inside the system:
 *
 * <ul>
 *   <li>A factor that is <b>active</b> is always asked for, whatever the switch says.
 *       An active factor that could be skipped is not a factor at all.</li>
 *   <li>An account with no active factor is only asked for when
 *       {@code app.mfa.enforced} is on and its role is one of the mandatory ones.
 *       The switch ships off, because the staff screen that configures the factor is
 *       built separately: with it off, the login answers exactly like before.</li>
 * </ul>
 */
public final class MfaPolicy {

    /** Roles the second factor is mandatory for once the switch is on. */
    private static final Set<Role> MANDATORY_ROLES =
            EnumSet.of(Role.AUXILIAR, Role.ADMIN, Role.PLATAFORMA);

    private final boolean enforced;

    public MfaPolicy(boolean enforced) {
        this.enforced = enforced;
    }

    public boolean isEnforced() {
        return enforced;
    }

    public boolean isMandatoryFor(Role role) {
        return role != null && MANDATORY_ROLES.contains(role);
    }

    public boolean isMandatoryFor(Set<Role> roles) {
        return roles != null && roles.stream().anyMatch(this::isMandatoryFor);
    }

    /** Whether the login of this account stops at the challenge step. */
    public boolean requiresChallenge(User user) {
        return user.isMfaActive() || (enforced && isMandatoryFor(user.roles()));
    }
}
