package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

import java.util.function.Supplier;

/**
 * Runs several platform-pool writes as one unit of work.
 *
 * <p>Signup and its confirmation touch tables owned by the platform pool (clinics, users
 * and the registration tokens), so their atomicity is not the tenant transaction: this
 * port is the application-layer view of that boundary, implemented over the platform
 * data source.
 */
public interface PlatformTransaction {

    /** Runs {@code action} inside one platform transaction and returns its result. */
    <T> T execute(Supplier<T> action);

    /** Runs {@code action} inside one platform transaction, discarding its result. */
    default void executeWithoutResult(Runnable action) {
        execute(() -> {
            action.run();
            return null;
        });
    }
}
