package co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers;

public interface RecordPatientDataConsentUseCase {

    void record(RecordPatientDataConsentCommand command);

    record RecordPatientDataConsentCommand(Long patientId, Long appointmentId, boolean whatsapp) {
    }
}
