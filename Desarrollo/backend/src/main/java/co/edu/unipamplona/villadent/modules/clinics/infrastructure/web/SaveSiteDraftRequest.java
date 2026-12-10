package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.JsonNode;

/** Body of {@code PUT /api/v1/clinic/site/draft}. */
public record SaveSiteDraftRequest(
        @NotNull @Min(value = 1, message = "La versión del borrador debe ser mayor o igual a 1.")
                Integer draftVersion,
        @NotNull JsonNode content) {}
