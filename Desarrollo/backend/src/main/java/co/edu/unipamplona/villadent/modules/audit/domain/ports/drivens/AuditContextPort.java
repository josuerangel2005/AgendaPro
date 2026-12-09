package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditActor;

import java.util.Optional;

/** Contexto de la petición en curso: actor, IP del cliente y clínica. */
public interface AuditContextPort {

    Optional<AuditActor> currentActor();

    String currentIp();

    Optional<Long> currentClinicId();
}
