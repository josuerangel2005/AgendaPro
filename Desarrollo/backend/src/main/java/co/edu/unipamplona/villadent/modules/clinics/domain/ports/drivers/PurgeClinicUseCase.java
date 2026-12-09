package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/**
 * RF16: hard deletes every row of a suspended clinic, leaving only its
 * tombstone. The caller must confirm the clinic slug, and the clinic must still
 * be suspended; both are checked by the implementation.
 */
public interface PurgeClinicUseCase {

    void purge(long clinicId, String confirmSlug);
}
