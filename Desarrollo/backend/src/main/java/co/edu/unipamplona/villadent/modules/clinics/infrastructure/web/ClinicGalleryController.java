package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.AddClinicGalleryImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicGalleryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.RemoveClinicGalleryImageUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicGalleryUseCase;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Photos of the home carousel of the auxiliary's own clinic. They live outside the settings
 * payload, so uploading one never rewrites the schedule, the colours or the privacy policy.
 */
@RestController
@RequestMapping("/api/v1/clinic/settings/gallery")
public class ClinicGalleryController {

    private final GetClinicGalleryUseCase getGallery;
    private final AddClinicGalleryImageUseCase addImage;
    private final RemoveClinicGalleryImageUseCase removeImage;
    private final UpdateClinicGalleryUseCase updateGallery;

    public ClinicGalleryController(
            GetClinicGalleryUseCase getGallery,
            AddClinicGalleryImageUseCase addImage,
            RemoveClinicGalleryImageUseCase removeImage,
            UpdateClinicGalleryUseCase updateGallery) {
        this.getGallery = getGallery;
        this.addImage = addImage;
        this.removeImage = removeImage;
        this.updateGallery = updateGallery;
    }

    @GetMapping
    public List<GalleryImageResponse> list() {
        return responses(getGallery.list(TenantContext.requireClinicId()));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<GalleryImageResponse> upload(
            @RequestPart("image") MultipartFile image,
            @RequestParam(name = "alt", required = false) String alt) throws IOException {
        ClinicGalleryImage created =
                addImage.add(TenantContext.requireClinicId(), image.getBytes(), alt);
        return ResponseEntity.status(HttpStatus.CREATED).body(GalleryImageResponse.of(created));
    }

    @PatchMapping("/{imageId}")
    public GalleryImageResponse updateAlt(
            @PathVariable long imageId, @RequestBody UpdateClinicGalleryImageRequest request) {
        return GalleryImageResponse.of(
                updateGallery.updateAlt(TenantContext.requireClinicId(), imageId, request.alt()));
    }

    @PutMapping("/order")
    public List<GalleryImageResponse> reorder(@RequestBody ReorderClinicGalleryRequest request) {
        return responses(
                updateGallery.reorder(TenantContext.requireClinicId(), request.ids()));
    }

    /** Removes the photo from the carousel; the row and its asset stay, inactive. */
    @DeleteMapping("/{imageId}")
    public ResponseEntity<Void> remove(@PathVariable long imageId) {
        removeImage.remove(TenantContext.requireClinicId(), imageId);
        return ResponseEntity.noContent().build();
    }

    private static List<GalleryImageResponse> responses(List<ClinicGalleryImage> images) {
        return images.stream().map(GalleryImageResponse::of).toList();
    }
}
