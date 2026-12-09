package co.edu.unipamplona.villadent.modules.patients.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.patients.domain.model.DataAuthorization;
import co.edu.unipamplona.villadent.modules.patients.domain.model.Patient;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.RecordPatientDataConsentUseCase.RecordPatientDataConsentCommand;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.ClinicPrivacyPolicyPort;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientDataAuthorizationRepository;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientRepository;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.VerificationPrivacyPort;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class RF16PatientDataRulesTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-08T12:00:00Z"), ZoneOffset.UTC);

    @Mock
    private PatientDataAuthorizationRepository authorizations;

    @Mock
    private PatientRepository patients;

    @Mock
    private VerificationPrivacyPort verification;

    private ClinicPrivacyPolicyPort privacyPolicies;

    @BeforeEach
    void setUp() {
        privacyPolicies = () -> "Política de privacidad de Villadent.";
    }

    @Test
    @DisplayName("CP-RF16-02: stores the authorization with the policy version and the moment it was granted")
    void recordsTheAuthorization() {
        RecordPatientDataConsentService service =
                new RecordPatientDataConsentService(authorizations, privacyPolicies, CLOCK);

        service.record(new RecordPatientDataConsentCommand(9L, 12L, true));

        ArgumentCaptor<DataAuthorization> saved = ArgumentCaptor.forClass(DataAuthorization.class);
        verify(authorizations).save(saved.capture());
        assertThat(saved.getValue().patientId()).isEqualTo(9L);
        assertThat(saved.getValue().appointmentId()).isEqualTo(12L);
        assertThat(saved.getValue().whatsapp()).isTrue();
        assertThat(saved.getValue().policyVersion()).isEqualTo("c3784ed49808");
        assertThat(saved.getValue().grantedAt()).isEqualTo(CLOCK.instant());
    }

    @Test
    @DisplayName("CP-RF16-02: an unpublished policy is recorded with the version of the empty string")
    void recordsTheEmptyPolicy() {
        ClinicPrivacyPolicyPort emptyPolicy = () -> null;
        RecordPatientDataConsentService service =
                new RecordPatientDataConsentService(authorizations, emptyPolicy, CLOCK);

        service.record(new RecordPatientDataConsentCommand(9L, 12L, true));

        ArgumentCaptor<DataAuthorization> saved = ArgumentCaptor.forClass(DataAuthorization.class);
        verify(authorizations).save(saved.capture());
        assertThat(saved.getValue().policyVersion()).isEqualTo("e3b0c44298fc");
    }

    @Test
    @DisplayName("CP-RF16-04: anonymizes the patient with a unique non-identifying phone")
    void anonymizesThePatient() {
        Patient original = new Patient(9L, "Ana María Rueda", "3001234567", true);
        when(patients.findById(9L)).thenReturn(Optional.of(original));
        AnonymizePatientService service = new AnonymizePatientService(patients, verification);

        service.anonymize(9L);

        ArgumentCaptor<Patient> saved = ArgumentCaptor.forClass(Patient.class);
        verify(patients).save(saved.capture());
        assertThat(saved.getValue().id()).isEqualTo(9L);
        assertThat(saved.getValue().fullName()).isEqualTo(Patient.ANONYMIZED_NAME);
        assertThat(saved.getValue().phone()).matches("^3\\d{9}$").isNotEqualTo("3001234567");
        assertThat(saved.getValue().isActive()).isTrue();
    }

    @Test
    @DisplayName("CP-RF16-04: a second deletion does not change the already anonymized row")
    void keepsTheAnonymizedRow() {
        Patient anonymized = new Patient(9L, Patient.ANONYMIZED_NAME, "3999999999", true);
        when(patients.findById(9L)).thenReturn(Optional.of(anonymized));
        AnonymizePatientService service = new AnonymizePatientService(patients, verification);

        service.anonymize(9L);

        verify(patients, never()).save(any());
    }
}
