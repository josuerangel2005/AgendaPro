package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/** Tells the form whether the chosen public address can be used. */
public interface CheckSlugAvailabilityUseCase {

    SlugAvailability check(String slug);

    /** {@code reason} explains an unavailable address; it is null when available. */
    record SlugAvailability(boolean available, String reason) {
    }
}
