package co.edu.unipamplona.villadent.modules.clinics.infrastructure.config;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteTarget;
import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The site document must match the frontend contract exactly. A block target has no {@code url}
 * and a URL target has no {@code blockId}, so the null components of {@link SiteTarget} are
 * omitted from every serialized site instead of being written as {@code null}.
 */
@Configuration
public class SiteJsonConfig {

    @Bean
    public JsonMapperBuilderCustomizer siteTargetNullOmissionCustomizer() {
        return builder -> builder.addMixIn(SiteTarget.class, SiteTargetMixin.class);
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    abstract static class SiteTargetMixin {}
}
