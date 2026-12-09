package co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers;

/** Number of active dentists of the clinic of the request, for the plan view (RF19). */
public interface ClinicDentistUsageUseCase {

    long activeDentists();
}
