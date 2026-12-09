package co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers;

/** Registra una entrada de auditoría dentro de la transacción de la acción. */
public interface RecordAuditEntryUseCase {

    void record(RecordAuditEntryCommand command);
}
