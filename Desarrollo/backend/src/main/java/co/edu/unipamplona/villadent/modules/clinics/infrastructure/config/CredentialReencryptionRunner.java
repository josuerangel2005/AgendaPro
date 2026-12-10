package co.edu.unipamplona.villadent.modules.clinics.infrastructure.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Runs the credential re-encryption once at startup when the operator asks for it
 * with {@code --app.credentials.reencrypt=true} (or the matching environment
 * variable). It is off by default, so an ordinary deployment never rewrites rows.
 */
@Component
public class CredentialReencryptionRunner implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(CredentialReencryptionRunner.class);

    private final CredentialReencryptionCommand command;
    private final boolean enabled;

    public CredentialReencryptionRunner(
            CredentialReencryptionCommand command,
            @Value("${app.credentials.reencrypt:false}") boolean enabled) {
        this.command = command;
        this.enabled = enabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            LOG.info("Credential re-encryption disabled (app.credentials.reencrypt=false).");
            return;
        }
        command.reencryptAll();
    }
}
