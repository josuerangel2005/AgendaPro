package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.audit.domain.model.ActorType;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;

/** Acción a auditar, descrita por quien la ejecuta. */
public record RecordAuditEntryCommand(
        ActorType actorType,
        AuditAction action,
        AuditTargetType targetType,
        String targetId,
        Long targetClinicId,
        String targetClinicSlug) {

    public static RecordAuditEntryCommand staff(
            AuditAction action, AuditTargetType targetType, String targetId) {
        return new RecordAuditEntryCommand(ActorType.STAFF, action, targetType, targetId, null, null);
    }

    public static RecordAuditEntryCommand patient(
            AuditAction action, AuditTargetType targetType, String targetId) {
        return new RecordAuditEntryCommand(ActorType.PACIENTE, action, targetType, targetId, null, null);
    }

    public static RecordAuditEntryCommand platform(
            AuditAction action, AuditTargetType targetType, String targetId,
            Long targetClinicId, String targetClinicSlug) {
        return new RecordAuditEntryCommand(
                ActorType.STAFF, action, targetType, targetId, targetClinicId, targetClinicSlug);
    }
}
