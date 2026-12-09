package co.edu.unipamplona.villadent.modules.audit.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.ActorType;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditActor;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditEntry;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditScope;
import co.edu.unipamplona.villadent.modules.audit.domain.model.PlatformAuditEntry;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditContextPort;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.AuditLog;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens.PlatformAuditLog;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;

public class RecordAuditEntryService implements RecordAuditEntryUseCase {

    private final AuditLog clinicLog;
    private final PlatformAuditLog platformLog;
    private final AuditContextPort context;
    private final Clock clock;

    public RecordAuditEntryService(
            AuditLog clinicLog, PlatformAuditLog platformLog, AuditContextPort context, Clock clock) {
        this.clinicLog = clinicLog;
        this.platformLog = platformLog;
        this.context = context;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void record(RecordAuditEntryCommand command) {
        AuditActor actor = resolveActor(command.actorType());
        Instant occurredAt = clock.instant();

        if (command.action().scope() == AuditScope.PLATAFORMA) {
            platformLog.record(new PlatformAuditEntry(
                    occurredAt,
                    actor.actorType(),
                    actor.userId(),
                    actor.userName(),
                    actor.roles(),
                    command.action(),
                    command.targetType(),
                    command.targetId(),
                    actor.ip(),
                    command.targetClinicId(),
                    command.targetClinicSlug()));
            return;
        }

        Long clinicId = command.targetClinicId() != null
                ? command.targetClinicId()
                : context.currentClinicId().orElse(null);
        if (clinicId == null) {
            throw new IllegalStateException("No hay una clínica en el contexto para auditar la acción.");
        }
        clinicLog.record(new AuditEntry(
                occurredAt,
                actor.actorType(),
                actor.userId(),
                actor.userName(),
                actor.roles(),
                command.action(),
                command.targetType(),
                command.targetId(),
                actor.ip(),
                clinicId));
    }

    private AuditActor resolveActor(ActorType actorType) {
        if (actorType == ActorType.STAFF) {
            return context.currentActor()
                    .orElseGet(() -> AuditActor.system(context.currentIp()));
        }
        return new AuditActor(actorType, null, null, java.util.List.of(), context.currentIp());
    }
}
