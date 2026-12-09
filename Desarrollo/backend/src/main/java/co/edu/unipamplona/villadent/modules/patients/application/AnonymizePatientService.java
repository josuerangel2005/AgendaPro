package co.edu.unipamplona.villadent.modules.patients.application;

import co.edu.unipamplona.villadent.modules.patients.domain.model.Patient;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.AnonymizePatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientRepository;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.VerificationPrivacyPort;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.transaction.annotation.Transactional;

public class AnonymizePatientService implements AnonymizePatientUseCase {

    private static final String PATIENT_NOT_FOUND = "No se encontró el paciente.";

    private final PatientRepository patients;

    private final VerificationPrivacyPort verification;

    public AnonymizePatientService(PatientRepository patients, VerificationPrivacyPort verification) {
        this.patients = patients;
        this.verification = verification;
    }

    @Override
    @Transactional
    public void anonymize(Long patientId) {
        Patient patient = patients.findById(patientId)
                .orElseThrow(() -> new NotFoundException(PATIENT_NOT_FOUND));
        verification.anonymizePhone(patient.phone());
        patients.clearReminderDiagnostics(patientId);
        if (Patient.ANONYMIZED_NAME.equals(patient.fullName())) {
            return;
        }
        patients.save(patient.anonymize(uniquePlaceholder(patient.phone())));
    }

    /**
     * The existing constraints require a unique phone of ten digits that starts with a
     * three. The placeholder keeps the shape of a Colombian mobile but identifies nobody.
     */
    private String uniquePlaceholder(String currentPhone) {
        String candidate;
        do {
            candidate = "3" + String.format("%09d", ThreadLocalRandom.current().nextInt(1_000_000_000));
        } while (candidate.equals(currentPhone) || patients.findByPhone(candidate).isPresent());
        return candidate;
    }
}
