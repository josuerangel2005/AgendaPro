package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/** RF16: platform administration downloads the full data of one clinic. */
public interface ExportClinicDataUseCase {

    ClinicDataExport export(long clinicId);
}
