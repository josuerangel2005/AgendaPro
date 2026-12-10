package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.SiteLimitExceededException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteContent;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.exc.UnrecognizedPropertyException;

/** Reads the site draft with the document whitelist enforced, without touching the global mapper. */
@Component
public class SiteDocumentParser {

    private final ObjectMapper strictMapper;

    public SiteDocumentParser(ObjectMapper objectMapper) {
        this.strictMapper = objectMapper.rebuild()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .build();
    }

    /**
     * Converts the raw JSON of the editor into the document model. An unknown key inside the
     * document is a rejected field, so it gets the same limit message as an over-long text.
     */
    public SiteContent parse(JsonNode content) {
        try {
            return strictMapper.treeToValue(content, SiteContent.class);
        } catch (UnrecognizedPropertyException exception) {
            throw new SiteLimitExceededException();
        } catch (JacksonException exception) {
            throw new HttpMessageNotReadableException("La solicitud no es válida.", exception, null);
        }
    }
}
