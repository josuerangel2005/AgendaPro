package co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers;

public interface ExportPatientDataUseCase {

    PatientDataExport export(Long patientId);
}
