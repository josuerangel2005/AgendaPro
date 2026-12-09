package co.edu.unipamplona.villadent.modules.appointments.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

public class DataConsentRequiredException extends DomainException {

    public static final String MESSAGE =
            "Debes autorizar el tratamiento de tus datos para agendar la cita.";

    public DataConsentRequiredException() {
        super("DATA_CONSENT_REQUIRED", MESSAGE, 400);
    }
}
