package co.edu.unipamplona.villadent.modules.clinics.domain.error;

import co.edu.unipamplona.villadent.shared.error.DomainException;

/** The document declares a block type that the editor does not know. */
public class SiteBlockTypeInvalidException extends DomainException {

    public SiteBlockTypeInvalidException() {
        super("SITE_BLOCK_TYPE_INVALID", "Tipo de bloque no válido.", 400);
    }
}
