package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;

/** One photo of the carousel: public data only, never the Cloudinary public id. */
public record GalleryImageResponse(long id, String url, String alt, int position) {

    public static GalleryImageResponse of(ClinicGalleryImage image) {
        return new GalleryImageResponse(image.id(), image.url(), image.alt(), image.position());
    }
}
