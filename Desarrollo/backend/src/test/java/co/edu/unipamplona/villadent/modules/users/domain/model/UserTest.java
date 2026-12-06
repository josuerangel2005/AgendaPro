package co.edu.unipamplona.villadent.modules.users.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.modules.users.domain.error.InvalidUserDataException;
import java.time.Instant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class UserTest {

    @Test
    void normalizesTheEmail() {
        User user = User.create("Ana", "  ANA@Villadent.CO ", "hash", Role.AUXILIAR);

        assertThat(user.email()).isEqualTo("ana@villadent.co");
        assertThat(user.isActive()).isTrue();
    }

    @Test
    void rejectsABlankName() {
        assertThatThrownBy(() -> User.create(" ", "ana@villadent.co", "hash", Role.AUXILIAR))
                .isInstanceOf(InvalidUserDataException.class);
    }

    @Test
    void rejectsAnInvalidEmail() {
        assertThatThrownBy(() -> User.create("Ana", "not-an-email", "hash", Role.AUXILIAR))
                .isInstanceOf(InvalidUserDataException.class);
    }

    @Test
    void changeActiveKeepsThePasswordHash() {
        User user = new User(1L, "Ana", "ana@villadent.co", "hash", Role.AUXILIAR, true);

        User inactive = user.changeActive(false);

        assertThat(inactive.isActive()).isFalse();
        assertThat(inactive.passwordHash()).isEqualTo("hash");
    }


    @Test
    @DisplayName("A multi-role account keeps every role through its mutations")
    void multiRoleAccountsKeepEveryRole() {
        User ownerDentist = User.createVerified(
                "Ana", "ana@villadent.co", "hash",
                java.util.EnumSet.of(Role.ODONTOLOGO, Role.ADMIN), 1L,
                Instant.parse("2026-12-05T12:00:00Z"));

        assertThat(ownerDentist.roles()).containsExactlyInAnyOrder(Role.ODONTOLOGO, Role.ADMIN);
        assertThat(ownerDentist.changeActive(false).roles())
                .containsExactlyInAnyOrder(Role.ODONTOLOGO, Role.ADMIN);
        assertThat(ownerDentist.changeIdentity("Ana María", "ana@villadent.co").roles())
                .containsExactlyInAnyOrder(Role.ODONTOLOGO, Role.ADMIN);
    }

    @Test
    @DisplayName("An account without a role is rejected")
    void anAccountNeedsAtLeastOneRole() {
        assertThatThrownBy(() -> User.createVerified(
                "Ana", "ana@villadent.co", "hash", java.util.Set.of(), 1L,
                Instant.parse("2026-12-05T12:00:00Z")))
                .isInstanceOf(InvalidUserDataException.class);
    }

    @Test
    @DisplayName("A pending account has no verified moment and cannot sign in yet")
    void aPendingAccountIsNotVerified() {
        User pending = User.createPending("Ana", "ana@villadent.co", "hash", Role.AUXILIAR, 1L);

        assertThat(pending.isEmailVerified()).isFalse();
        assertThat(pending.emailVerifiedAt()).isNull();
    }

    @Test
    @DisplayName("An account verified by design states its moment explicitly")
    void anExemptAccountIsVerifiedAtTheGivenMoment() {
        Instant moment = Instant.parse("2026-11-30T15:00:00Z");

        User verified = User.createVerified("Ana", "ana@villadent.co", "hash", Role.AUXILIAR, 1L, moment);

        assertThat(verified.isEmailVerified()).isTrue();
        assertThat(verified.emailVerifiedAt()).isEqualTo(moment);
    }

    @Test
    @DisplayName("Confirming the address keeps the rest of the account untouched")
    void markEmailVerifiedOnlyAddsTheMoment() {
        Instant moment = Instant.parse("2026-11-30T15:00:00Z");
        User pending = new User(5L, "Ana", "ana@villadent.co", "hash", Role.ODONTOLOGO, true, 1L, null);

        User verified = pending.markEmailVerified(moment);

        assertThat(verified.isEmailVerified()).isTrue();
        assertThat(verified.emailVerifiedAt()).isEqualTo(moment);
        assertThat(verified.id()).isEqualTo(5L);
        assertThat(verified.role()).isEqualTo(Role.ODONTOLOGO);
        assertThat(verified.clinicId()).isEqualTo(1L);
        assertThat(pending.isEmailVerified()).as("the original stays pending").isFalse();
    }

    @Test
    @DisplayName("Deactivating, editing the identity and changing the factory keep the verification state")
    void theVerificationStateSurvivesTheOtherChanges() {
        Instant moment = Instant.parse("2026-11-30T15:00:00Z");
        User verified = User.createVerified("Ana", "ana@villadent.co", "hash", Role.AUXILIAR, 1L, moment);

        assertThat(verified.changeActive(false).emailVerifiedAt()).isEqualTo(moment);
        assertThat(verified.changeIdentity("Ana Ruiz", "ana.ruiz@villadent.co").emailVerifiedAt())
                .isEqualTo(moment);
    }
}
