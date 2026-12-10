package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PublishSiteUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import org.springframework.transaction.annotation.Transactional;

public class PublishSiteService implements PublishSiteUseCase {

    private final SiteRepository siteRepository;
    private final RecordAuditEntryUseCase auditLog;

    public PublishSiteService(SiteRepository siteRepository, RecordAuditEntryUseCase auditLog) {
        this.siteRepository = siteRepository;
        this.auditLog = auditLog;
    }

    @Override
    @Transactional
    public SiteSnapshot publish(long clinicId) {
        SiteSnapshot snapshot = siteRepository.findSnapshot(clinicId);
        siteRepository.publish(clinicId, snapshot.draft());
        auditLog.record(
                RecordAuditEntryCommand.staff(
                        AuditAction.PUBLICAR_SITIO, AuditTargetType.CLINICA, String.valueOf(clinicId)));
        return siteRepository.findSnapshot(clinicId);
    }
}
