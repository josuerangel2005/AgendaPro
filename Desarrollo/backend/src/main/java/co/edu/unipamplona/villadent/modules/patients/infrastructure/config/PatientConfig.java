package co.edu.unipamplona.villadent.modules.patients.infrastructure.config;

import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.PatientAppointmentsUseCase;
import co.edu.unipamplona.villadent.modules.patients.application.AnonymizePatientService;
import co.edu.unipamplona.villadent.modules.patients.application.ExportPatientDataService;
import co.edu.unipamplona.villadent.modules.patients.application.FindPatientService;
import co.edu.unipamplona.villadent.modules.patients.application.ListPatientsService;
import co.edu.unipamplona.villadent.modules.patients.application.NormalizePhoneService;
import co.edu.unipamplona.villadent.modules.patients.application.RecordPatientDataConsentService;
import co.edu.unipamplona.villadent.modules.patients.application.RegisterPatientService;
import co.edu.unipamplona.villadent.modules.patients.application.ResolvePatientService;
import co.edu.unipamplona.villadent.modules.patients.application.SetPatientActiveService;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.AnonymizePatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ExportPatientDataUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.FindPatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ListPatientsUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.NormalizePhoneUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.RecordPatientDataConsentUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.RegisterPatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ResolvePatientUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.SetPatientActiveUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.ClinicCountryPort;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.ClinicPrivacyPolicyPort;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientDataAuthorizationRepository;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientRepository;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.VerificationPrivacyPort;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class PatientConfig {

    @Bean
    public RegisterPatientUseCase registerPatientUseCase(PatientRepository patients) {
        return new RegisterPatientService(patients);
    }

    @Bean
    public ListPatientsUseCase listPatientsUseCase(
            PatientRepository patients, RecordAuditEntryUseCase audit) {
        return new ListPatientsService(patients, audit);
    }

    @Bean
    public FindPatientUseCase findPatientUseCase(PatientRepository patients) {
        return new FindPatientService(patients);
    }

    @Bean
    public ResolvePatientUseCase resolvePatientUseCase(PatientRepository patients) {
        return new ResolvePatientService(patients);
    }

    @Bean
    public SetPatientActiveUseCase setPatientActiveUseCase(PatientRepository patients) {
        return new SetPatientActiveService(patients);
    }

    @Bean
    public NormalizePhoneUseCase normalizePhoneUseCase(ClinicCountryPort countries) {
        return new NormalizePhoneService(countries);
    }

    @Bean
    public RecordPatientDataConsentUseCase recordPatientDataConsentUseCase(
            PatientDataAuthorizationRepository authorizations,
            ClinicPrivacyPolicyPort privacyPolicies,
            Clock clock) {
        return new RecordPatientDataConsentService(authorizations, privacyPolicies, clock);
    }

    @Bean
    public AnonymizePatientUseCase anonymizePatientUseCase(PatientRepository patients, VerificationPrivacyPort verification) {
        return new AnonymizePatientService(patients, verification);
    }

    @Bean
    public ExportPatientDataUseCase exportPatientDataUseCase(
            PatientRepository patients,
            PatientAppointmentsUseCase appointments,
            PatientDataAuthorizationRepository authorizations,
            RecordAuditEntryUseCase audit) {
        return new ExportPatientDataService(patients, appointments, authorizations, audit);
    }
}
