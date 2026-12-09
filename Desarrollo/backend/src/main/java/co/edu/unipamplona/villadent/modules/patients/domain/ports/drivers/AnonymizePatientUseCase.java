package co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers;

public interface AnonymizePatientUseCase {

    /**
     * Replaces the name and the phone of the patient with non-identifying values.
     * The row stays so the reports of past appointments do not change.
     */
    void anonymize(Long patientId);
}
