package co.edu.unipamplona.villadent.modules.patients.application;

import co.edu.unipamplona.villadent.modules.patients.domain.model.DataAuthorization;
import co.edu.unipamplona.villadent.modules.patients.domain.model.PrivacyPolicyVersion;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.RecordPatientDataConsentUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.ClinicPrivacyPolicyPort;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientDataAuthorizationRepository;
import java.time.Clock;
import org.springframework.transaction.annotation.Transactional;

public class RecordPatientDataConsentService implements RecordPatientDataConsentUseCase {

    private final PatientDataAuthorizationRepository authorizations;
    private final ClinicPrivacyPolicyPort privacyPolicies;
    private final Clock clock;

    public RecordPatientDataConsentService(
            PatientDataAuthorizationRepository authorizations,
            ClinicPrivacyPolicyPort privacyPolicies,
            Clock clock) {
        this.authorizations = authorizations;
        this.privacyPolicies = privacyPolicies;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void record(RecordPatientDataConsentCommand command) {
        String policyVersion = PrivacyPolicyVersion.of(privacyPolicies.privacyPolicy());
        authorizations.save(DataAuthorization.granted(
                command.patientId(),
                command.appointmentId(),
                command.whatsapp(),
                policyVersion,
                clock.instant()));
    }
}
