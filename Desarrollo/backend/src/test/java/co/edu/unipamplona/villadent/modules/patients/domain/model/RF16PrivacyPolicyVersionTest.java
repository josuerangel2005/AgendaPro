package co.edu.unipamplona.villadent.modules.patients.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class RF16PrivacyPolicyVersionTest {

    @Test
    @DisplayName("CP-RF16-02: the policy version is the first 12 hex characters of its SHA-256")
    void hashesThePolicyText() {
        assertThat(PrivacyPolicyVersion.of("Política de privacidad de Villadent."))
                .isEqualTo("c3784ed49808");
    }

    @Test
    @DisplayName("CP-RF16-02: an empty policy hashes the empty string")
    void hashesTheEmptyPolicy() {
        assertThat(PrivacyPolicyVersion.of(null)).isEqualTo("e3b0c44298fc");
        assertThat(PrivacyPolicyVersion.of("")).isEqualTo("e3b0c44298fc");
    }
}
