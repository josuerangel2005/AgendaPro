package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import java.util.Optional;

/**
 * Resolves the clinic of a request from its slug, its verified domain, or its id.
 */
public interface FindClinicBySlugUseCase {

    Optional<Clinic> findBySlug(String slug);

    Optional<Clinic> findByDomain(String domain);

    Optional<Clinic> findById(Long id);

    /**
     * Tells whether the domain is registered for some clinic, verified or not, active or not.
     */
    boolean isRegisteredDomain(String domain);

    /**
     * Tells whether the clinic is a public signup that still waits for the confirmation of
     * its administrator, so login may resolve it before it becomes public.
     */
    boolean isPendingSignup(Long clinicId);
}
