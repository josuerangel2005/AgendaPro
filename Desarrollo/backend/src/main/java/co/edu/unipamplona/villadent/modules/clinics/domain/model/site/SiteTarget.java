package co.edu.unipamplona.villadent.modules.clinics.domain.model.site;

/**
 * Destination of a link inside the public site. Either it points to a block of the
 * document ({@code kind = "block"}) or to an external URL ({@code kind = "url"}).
 */
public record SiteTarget(String kind, String blockId, String url) {

    public static final String KIND_BLOCK = "block";
    public static final String KIND_URL = "url";

    public static SiteTarget toBlock(String blockId) {
        return new SiteTarget(KIND_BLOCK, blockId, null);
    }

    public static SiteTarget toUrl(String url) {
        return new SiteTarget(KIND_URL, null, url);
    }
}
