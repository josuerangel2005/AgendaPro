package co.edu.unipamplona.villadent.modules.users.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class PasswordChangeCodeTest {

    private static final Instant NOW = Instant.parse("2026-12-08T12:00:00Z");

    @Test
    @DisplayName("A fresh code lives ten minutes and starts with no attempts")
    void freshCodeLivesTenMinutes() {
        PasswordChangeCode code = PasswordChangeCode.issue("hash", 7L, NOW);

        assertThat(code.expiresAt()).isEqualTo(NOW.plus(PasswordChangeCode.VALIDITY));
        assertThat(code.attempts()).isZero();
        assertThat(code.isUsed()).isFalse();
        assertThat(code.isExpired(NOW)).isFalse();
        assertThat(code.isActive(NOW)).isTrue();
    }

    @Test
    @DisplayName("The fifth failure and the expiry both kill the code")
    void fifthFailureAndExpiryKillTheCode() {
        PasswordChangeCode code = PasswordChangeCode.issue("hash", 7L, NOW);

        assertThat(code.withAttempts(PasswordChangeCode.MAX_ATTEMPTS - 1).isActive(NOW)).isTrue();
        assertThat(code.withAttempts(PasswordChangeCode.MAX_ATTEMPTS).isActive(NOW)).isFalse();
        assertThat(code.isActive(NOW.plus(PasswordChangeCode.VALIDITY))).isFalse();
        assertThat(code.markUsed(NOW).isUsed()).isTrue();
        assertThat(code.markUsed(NOW).isActive(NOW)).isFalse();
    }
}
