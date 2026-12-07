package co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers;

public interface UpdateProcedureUseCase {

    ProcedureResult update(Long id, UpdateProcedureCommand command);

    record UpdateProcedureCommand(String name, int durationMinutes, int priceCop) {
    }
}
