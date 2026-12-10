package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import jakarta.validation.constraints.NotNull;

/** Body of {@code PUT /api/v1/clinic/site/draft}. */
public record SaveSiteDraftRequest(@NotNull Integer draftVersion, @NotNull SiteContent content) {}
