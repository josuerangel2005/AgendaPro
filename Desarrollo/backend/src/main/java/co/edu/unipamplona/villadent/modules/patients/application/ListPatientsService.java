package co.edu.unipamplona.villadent.modules.patients.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.ListPatientsUseCase;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivers.PatientResult;
import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.PatientRepository;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;

public class ListPatientsService implements ListPatientsUseCase {

    private final PatientRepository patients;
    private final RecordAuditEntryUseCase audit;

    public ListPatientsService(PatientRepository patients, RecordAuditEntryUseCase audit) {
        this.patients = patients;
        this.audit = audit;
    }

    @Override
    @Transactional
    public List<PatientResult> list() {
        List<PatientResult> found = patients.findAll().stream().map(RegisterPatientService::toResult).toList();
        found.forEach(patient -> audit.record(RecordAuditEntryCommand.staff(
                AuditAction.VER_PACIENTE, AuditTargetType.PACIENTE, String.valueOf(patient.id()))));
        return found;
    }
}
