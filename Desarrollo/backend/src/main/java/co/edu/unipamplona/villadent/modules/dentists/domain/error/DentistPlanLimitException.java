package co.edu.unipamplona.villadent.modules.dentists.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The Gratis plan does not allow another active dentist (RF19, S3). */
public class DentistPlanLimitException extends DomainException {

    public static final String MESSAGE =
            "Tu plan permite 1 odontólogo activo. Pasa a Pro para agregar más.";

    public DentistPlanLimitException() {
        super("PLAN_DENTIST_LIMIT", MESSAGE, 409);
    }
}
