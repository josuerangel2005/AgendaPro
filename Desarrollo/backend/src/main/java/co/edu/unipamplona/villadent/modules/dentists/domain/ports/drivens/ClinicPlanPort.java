package co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens;

/** Plan rules of the clinic that owns the dentist being handled (RF19). */
public interface ClinicPlanPort {

    /** Active-dentist limit, or {@code null} when the effective plan has no limit. */
    Integer dentistLimit();

    /**
     * Locks the clinic row for the rest of the current transaction, so two concurrent
     * activations cannot both read the same active count and both pass the limit.
     */
    void lockForDentistLimit();
}
