package co.edu.unipamplona.villadent.modules.patients.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.PatientAppointmentsUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.model.DataAuthorization;
import co.edu.unipamplona.villadent.modules.patients.domain.model.Patient;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ExportPatientDataUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.PatientDataExport;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientDataAuthorizationRepository;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientRepository;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

public class ExportPatientDataService implements ExportPatientDataUseCase {

    private static final String PATIENT_NOT_FOUND = "No se encontró el paciente.";

    private final PatientRepository patients;
    private final PatientAppointmentsUseCase appointments;
    private final PatientDataAuthorizationRepository authorizations;
    private final RecordAuditEntryUseCase audit;

    public ExportPatientDataService(
            PatientRepository patients,
            PatientAppointmentsUseCase appointments,
            PatientDataAuthorizationRepository authorizations,
            RecordAuditEntryUseCase audit) {
        this.patients = patients;
        this.appointments = appointments;
        this.authorizations = authorizations;
        this.audit = audit;
    }

    @Override
    @Transactional
    public PatientDataExport export(Long patientId) {
        Patient patient = patients.findById(patientId)
                .orElseThrow(() -> new NotFoundException(PATIENT_NOT_FOUND));
        List<PatientDataExport.AppointmentData> appointmentData = appointments.listByPatientId(patientId)
                .stream()
                .map(summary -> new PatientDataExport.AppointmentData(
                        summary.id(),
                        summary.code(),
                        summary.date(),
                        summary.time(),
                        summary.status(),
                        summary.dentistId(),
                        summary.procedureId()))
                .toList();
        audit.record(RecordAuditEntryCommand.staff(
                AuditAction.EXPORTAR_DATOS_PACIENTE, AuditTargetType.PACIENTE, String.valueOf(patientId)));
        List<PatientDataExport.AuthorizationData> authorizationData =
                authorizations.findByPatientId(patientId)
                        .stream()
                        .map(ExportPatientDataService::toAuthorizationData)
                        .toList();
        return new PatientDataExport(
                RegisterPatientService.toResult(patient), appointmentData, authorizationData);
    }

    private static PatientDataExport.AuthorizationData toAuthorizationData(DataAuthorization authorization) {
        return new PatientDataExport.AuthorizationData(
                authorization.grantedAt(), authorization.policyVersion(), authorization.whatsapp());
    }
}
