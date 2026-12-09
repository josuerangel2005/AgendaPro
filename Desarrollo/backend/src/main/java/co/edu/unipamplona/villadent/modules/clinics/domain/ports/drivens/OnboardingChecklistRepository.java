package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

/** Reads, from the data the clinic already has, the state of its first steps. */
public interface OnboardingChecklistRepository {

    /** Whether the schedule stopped being the platform default. */
    boolean scheduleCustomized(long clinicId);

    boolean hasProcedures(long clinicId);

    boolean hasDentists(long clinicId);

    boolean hasWhatsapp(long clinicId);
}
