package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteLimitExceededException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PublishSiteUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteVersionRepository;
import org.springframework.transaction.annotation.Transactional;

public class PublishSiteService implements PublishSiteUseCase {

    private static final int MAX_NOTE = 120;

    private final SiteRepository siteRepository;
    private final SiteVersionRepository versionRepository;
    private final RecordAuditEntryUseCase auditLog;

    public PublishSiteService(
            SiteRepository siteRepository,
            SiteVersionRepository versionRepository,
            RecordAuditEntryUseCase auditLog) {
        this.siteRepository = siteRepository;
        this.versionRepository = versionRepository;
        this.auditLog = auditLog;
    }

    @Override
    @Transactional
    public SiteSnapshot publish(long clinicId, String note, long staffUserId) {
        String normalizedNote = note == null || note.isBlank() ? null : note;
        if (normalizedNote != null && normalizedNote.length() > MAX_NOTE) {
            throw new SiteLimitExceededException();
        }
        SiteSnapshot snapshot = siteRepository.findSnapshot(clinicId);
        siteRepository.publish(clinicId, snapshot.draft());
        // The immutable version is stored in the same transaction as the publish, so a failure in
        // either step leaves neither the public page nor the history half updated.
        versionRepository.recordVersion(clinicId, snapshot.draft(), normalizedNote, staffUserId);
        auditLog.record(
                RecordAuditEntryCommand.staff(
                        AuditAction.PUBLICAR_SITIO, AuditTargetType.CLINICA, String.valueOf(clinicId)));
        return siteRepository.findSnapshot(clinicId);
    }
}
