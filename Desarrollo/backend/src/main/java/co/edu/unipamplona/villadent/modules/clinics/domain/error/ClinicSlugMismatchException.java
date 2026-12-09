package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

public class ClinicSlugMismatchException extends DomainException {

    public ClinicSlugMismatchException() {
        super("CLINIC_SLUG_MISMATCH", "El slug no coincide con la clínica.", 400);
    }
}
