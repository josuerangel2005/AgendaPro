package co.edu.unipamplona.villadent.modules.dentists.application;

import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ClinicDentistUsageUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.DentistRepository;

public class ClinicDentistUsageService implements ClinicDentistUsageUseCase {

    private final DentistRepository dentists;

    public ClinicDentistUsageService(DentistRepository dentists) {
        this.dentists = dentists;
    }

    @Override
    public long activeDentists() {
        return dentists.countActive();
    }
}
