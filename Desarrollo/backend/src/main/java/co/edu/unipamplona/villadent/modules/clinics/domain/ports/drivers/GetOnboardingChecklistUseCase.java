package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import java.util.List;

/**
 * The «Primeros pasos» checklist of the staff home, derived from the clinic's own data.
 * The clinic arrives as an argument because the application layer never reads a tenant.
 */
public interface GetOnboardingChecklistUseCase {

    List<OnboardingItem> checklist(long clinicId);

    /** {@code route} is the existing settings page where the missing data is filled in. */
    record OnboardingItem(String key, String label, boolean done, String route) {
    }
}
