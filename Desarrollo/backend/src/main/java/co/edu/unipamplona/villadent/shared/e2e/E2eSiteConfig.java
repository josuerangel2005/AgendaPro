package co.edu.unipamplona.villadent.shared.e2e;

import co.edu.unipamplona.villadent.modules.clinics.application.SaveSiteDraftService;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveSiteDraftUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteImageStorage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.SiteRepository;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;

/**
 * E2E-only stand-in for the Cloudinary-backed site image storage.
 *
 * <p>The e2e stack runs without a Cloudinary account and must never call it, so this
 * configuration replaces the storage with one that returns a well-formed Cloudinary URL and
 * keeps the draft validator on the same cloud name. It only exists under the {@code e2e}
 * profile: production keeps the real storage and its URL validation untouched.
 */
@Configuration
@Profile("e2e")
public class E2eSiteConfig {

    /** Cloud name the fake upload URLs and the draft validator agree on. */
    static final String CLOUD_NAME = "demo";

    @Bean
    @Primary
    public SiteImageStorage e2eSiteImageStorage() {
        return (bytes, contentType) ->
                "https://res.cloudinary.com/" + CLOUD_NAME
                        + "/image/upload/site-" + UUID.randomUUID() + ".png";
    }

    @Bean
    @Primary
    public SaveSiteDraftUseCase e2eSaveSiteDraftUseCase(SiteRepository sites) {
        return new SaveSiteDraftService(sites, CLOUD_NAME);
    }
}
