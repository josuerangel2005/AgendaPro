package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SignupSlugInvalidException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SignupSlugTakenException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.SignupRules;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.CheckSlugAvailabilityUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupRepository;

/** Answers the form whether the chosen public address can be used, and why not. */
public class SlugAvailabilityService implements CheckSlugAvailabilityUseCase {

    private final ClinicSignupRepository signups;

    public SlugAvailabilityService(ClinicSignupRepository signups) {
        this.signups = signups;
    }

    @Override
    public SlugAvailability check(String slug) {
        String normalized = SignupRules.normalizeSlug(slug);
        if (!SignupRules.isValidSlug(normalized)) {
            return new SlugAvailability(false, SignupSlugInvalidException.MESSAGE);
        }
        if (SignupRules.isReservedSlug(normalized) || signups.slugTaken(normalized)) {
            return new SlugAvailability(false, SignupSlugTakenException.MESSAGE);
        }
        return new SlugAvailability(true, null);
    }
}
