package co.edu.unipamplona.villadent.modules.appointments.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The Gratis plan reached its monthly appointment limit (RF19, S3). */
public class AppointmentPlanLimitException extends DomainException {

    public static final String MESSAGE =
            "Esta clínica no puede recibir más citas este mes.";

    public AppointmentPlanLimitException() {
        super("PLAN_APPOINTMENT_LIMIT", MESSAGE, 409);
    }
}
