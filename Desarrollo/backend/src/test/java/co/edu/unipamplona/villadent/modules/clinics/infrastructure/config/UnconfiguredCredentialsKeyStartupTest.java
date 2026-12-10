package co.edu.unipamplona.villadent.modules.clinics.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.CredentialCipher;
import co.edu.unipamplona.villadent.modules.clinics.infrastructure.security.UnconfiguredCredentialCipher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = {
        "app.credentials-key=",
        "app.bootstrap-admin.enabled=false",
        "app.reminders.scheduler.enabled=false"
})
class UnconfiguredCredentialsKeyStartupTest {

    @Autowired
    private CredentialCipher cipher;

    @Test
    void startsWithoutAKeyAndRefusesCredentialOperations() {
        assertThat(cipher).isInstanceOf(UnconfiguredCredentialCipher.class);
        assertThatThrownBy(() -> cipher.encrypt(1L, "token-privado"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_CREDENTIALS_KEY");
        assertThatThrownBy(() -> cipher.decrypt(1L, new byte[] {1, 2, 3}))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_CREDENTIALS_KEY");
    }
}
