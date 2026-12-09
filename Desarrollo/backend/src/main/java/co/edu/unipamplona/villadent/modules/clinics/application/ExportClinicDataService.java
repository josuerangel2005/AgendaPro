package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ClinicDataExport;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ExportClinicDataUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads the whole record of one clinic so a platform administrator can keep it before
 * the clinic is deleted. The read runs on the platform pool, which bypasses row level
 * security, because a deleted clinic no longer has a tenant to scope the query to.
 */
public class ExportClinicDataService implements ExportClinicDataUseCase {

    private final PlatformClinicRepository clinics;
    private final RecordAuditEntryUseCase audit;

    public ExportClinicDataService(PlatformClinicRepository clinics, RecordAuditEntryUseCase audit) {
        this.clinics = clinics;
        this.audit = audit;
    }

    @Override
    @Transactional("platformTransactionManager")
    public ClinicDataExport export(long clinicId) {
        ClinicDataExport export = clinics.exportClinicData(clinicId);
        String slug = clinics.findById(clinicId).map(clinic -> clinic.slug().value()).orElse(null);
        audit.record(RecordAuditEntryCommand.platform(
                AuditAction.EXPORTAR_CLINICA,
                AuditTargetType.CLINICA,
                String.valueOf(clinicId),
                clinicId,
                slug));
        return export;
    }
}
