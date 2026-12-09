package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ClinicDataExport;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ExportClinicDataUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;

/**
 * Reads the whole record of one clinic so a platform administrator can keep it before
 * the clinic is deleted. The read runs on the platform pool, which bypasses row level
 * security, because a deleted clinic no longer has a tenant to scope the query to.
 */
public class ExportClinicDataService implements ExportClinicDataUseCase {

    private final PlatformClinicRepository clinics;

    public ExportClinicDataService(PlatformClinicRepository clinics) {
        this.clinics = clinics;
    }

    @Override
    public ClinicDataExport export(long clinicId) {
        return clinics.exportClinicData(clinicId);
    }
}
