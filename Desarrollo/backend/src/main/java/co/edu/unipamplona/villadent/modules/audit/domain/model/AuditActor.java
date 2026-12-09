package co.edu.unipamplona.villadent.modules.audit.domain.model;

import java.util.List;

/** Autor de una entrada de auditoría, resuelto desde la petición en curso. */
public record AuditActor(
        ActorType actorType,
        Long userId,
        String userName,
        List<String> roles,
        String ip) {

    public AuditActor {
        roles = roles == null ? List.of() : List.copyOf(roles);
    }

    public static AuditActor system(String ip) {
        return new AuditActor(ActorType.SISTEMA, null, null, List.of(), ip);
    }
}
