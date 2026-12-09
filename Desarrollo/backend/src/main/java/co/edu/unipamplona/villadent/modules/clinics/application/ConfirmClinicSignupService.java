package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SignupTokenInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ConfirmClinicSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformTransaction;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.EmailVerificationSecrets;
import java.time.Clock;
import java.time.Instant;

/**
 * Opens the confirmation link: the token is spent once, and the clinic becomes active and
 * public together with the verified address of its administrator.
 */
public class ConfirmClinicSignupService implements ConfirmClinicSignupUseCase {

    private final ClinicSignupRepository signups;
    private final EmailVerificationSecrets secrets;
    private final Clock clock;
    private final PlatformTransaction transactions;

    public ConfirmClinicSignupService(
            ClinicSignupRepository signups,
            EmailVerificationSecrets secrets,
            Clock clock,
            PlatformTransaction transactions) {
        this.signups = signups;
        this.secrets = secrets;
        this.clock = clock;
        this.transactions = transactions;
    }

    @Override
    public String confirm(String token) {
        if (token == null || token.isBlank()) {
            throw new SignupTokenInvalidException();
        }
        Instant now = clock.instant();
        String tokenHash = secrets.hash(token);
        // Spending the link and activating the clinic/user are one unit of work: a failure
        // while activating rolls the token back so the link is still usable.
        return transactions.execute(() -> {
            ClinicSignupRepository.Reference reference = signups.consume(tokenHash, now)
                    .orElseThrow(SignupTokenInvalidException::new);
            return signups.confirm(reference.clinicId(), reference.userId(), now)
                    .orElseThrow(SignupTokenInvalidException::new);
        });
    }
}
