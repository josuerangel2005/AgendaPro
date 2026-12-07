package co.edu.unipamplona.villadent.modules.procedures.application;

import co.edu.unipamplona.villadent.modules.procedures.domain.model.Procedure;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.ProcedureResult;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.UpdateProcedureUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivens.ProcedureRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import org.springframework.transaction.annotation.Transactional;

public class UpdateProcedureService implements UpdateProcedureUseCase {

    private final ProcedureRepository procedures;

    public UpdateProcedureService(ProcedureRepository procedures) {
        this.procedures = procedures;
    }

    @Override
    @Transactional
    public ProcedureResult update(Long id, UpdateProcedureCommand command) {
        Procedure procedure = procedures.findById(id)
                .orElseThrow(() -> new NotFoundException("No se encontró el procedimiento."));
        procedures.findByNameIgnoreCase(command.name())
                .filter(found -> !found.id().equals(id))
                .ifPresent(found -> {
                    throw new ConflictException(
                            "PROCEDURE_ALREADY_EXISTS",
                            "Ya existe un procedimiento con ese nombre.");
                });
        return RegisterProcedureService.toResult(procedures.save(
                procedure.changeDetails(command.name(), command.durationMinutes(), command.priceCop())));
    }
}
