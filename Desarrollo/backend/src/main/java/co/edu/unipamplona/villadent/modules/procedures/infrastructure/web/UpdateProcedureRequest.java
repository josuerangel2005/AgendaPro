package co.edu.unipamplona.villadent.modules.procedures.infrastructure.web;

import jakarta.validation.constraints.NotNull;

public record UpdateProcedureRequest(
        String name,
        int durationMinutes,
        @NotNull(message = "El precio del procedimiento es obligatorio.") Integer priceCop) {
}
