package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

/** Uploads an image for the site editor and returns its public URL. */
public interface UploadSiteImageUseCase {

    String upload(long clinicId, byte[] bytes);
}
