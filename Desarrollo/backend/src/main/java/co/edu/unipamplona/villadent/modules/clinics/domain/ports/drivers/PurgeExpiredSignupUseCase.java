package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/**
 * RF18: hard deletes every public signup that is still unconfirmed after the configured
 * retention period, together with everything the signup created. Freeing both the slug and
 * the administrator email lets the same person sign up again.
 *
 * <p>A confirmed clinic is never touched, and a signup younger than the retention is kept.
 * Each clinic is deleted in its own transaction, so one failure is logged and does not
 * stop the rest.
 *
 * @return how many expired signups were actually deleted
 */
public interface PurgeExpiredSignupUseCase {

    int purgeExpired();
}
