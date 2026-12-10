package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens;

/** Stores images uploaded from the site editor and returns their public URL. */
public interface SiteImageStorage {

    String store(byte[] bytes, String contentType);
}
