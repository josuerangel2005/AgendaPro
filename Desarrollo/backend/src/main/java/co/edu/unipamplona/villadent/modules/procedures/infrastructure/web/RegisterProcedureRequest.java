package co.edu.unipamplona.villadent.modules.procedures.infrastructure.web;

import jakarta.validation.constraints.NotNull;
import java.util.List;

public record RegisterProcedureRequest(
        String name,
        int durationMinutes,
        @NotNull(message = "El precio del procedimiento es obligatorio.") Integer priceCop,
        List<Long> dentistIds) {

    public RegisterProcedureRequest {
        dentistIds = dentistIds == null ? List.of() : List.copyOf(dentistIds);
    }
}
