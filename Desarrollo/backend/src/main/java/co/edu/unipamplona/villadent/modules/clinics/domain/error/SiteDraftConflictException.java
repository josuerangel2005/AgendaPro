package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.ConflictException;

/** Another person saved the draft after the version the client is editing. */
public class SiteDraftConflictException extends ConflictException {

    public SiteDraftConflictException() {
        super(
                "SITE_DRAFT_CONFLICT",
                "Otra persona modificó el borrador. Recarga para ver la última versión.");
    }
}
