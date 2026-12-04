package co.edu.unipamplona.villadent.modules.clinics.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryImageNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicGalleryOrderException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class UpdateClinicGalleryServiceTest {

    private static final long CLINIC_ID = 7L;
    private static final ClinicGalleryImage FIRST =
            new ClinicGalleryImage(1L, "https://example.test/1.png", null, 0);
    private static final ClinicGalleryImage SECOND =
            new ClinicGalleryImage(2L, "https://example.test/2.png", "Sala", 1);

    private final ClinicGalleryRepository gallery = mock(ClinicGalleryRepository.class);
    private final UpdateClinicGalleryService service = new UpdateClinicGalleryService(gallery);

    @Test
    @DisplayName("The order must name every active photo exactly once")
    void reordersOnlyWithTheExactSetOfActivePhotos() {
        when(gallery.findActive(CLINIC_ID))
                .thenReturn(List.of(FIRST, SECOND))
                .thenReturn(List.of(
                        new ClinicGalleryImage(2L, SECOND.url(), SECOND.alt(), 0),
                        new ClinicGalleryImage(1L, FIRST.url(), FIRST.alt(), 1)));

        List<ClinicGalleryImage> result = service.reorder(CLINIC_ID, List.of(2L, 1L));

        assertThat(result).extracting(ClinicGalleryImage::id).containsExactly(2L, 1L);
        verify(gallery).saveOrder(CLINIC_ID, List.of(2L, 1L));
    }

    @Test
    @DisplayName("A missing, extra or repeated id answers INVALID_CLINIC_GALLERY_ORDER")
    void rejectsAnOrderThatDoesNotMatch() {
        when(gallery.findActive(CLINIC_ID)).thenReturn(List.of(FIRST, SECOND));

        assertThatThrownBy(() -> service.reorder(CLINIC_ID, List.of(1L)))
                .isInstanceOf(InvalidClinicGalleryOrderException.class);
        assertThatThrownBy(() -> service.reorder(CLINIC_ID, List.of(1L, 2L, 3L)))
                .isInstanceOf(InvalidClinicGalleryOrderException.class);
        assertThatThrownBy(() -> service.reorder(CLINIC_ID, List.of(1L, 1L)))
                .isInstanceOf(InvalidClinicGalleryOrderException.class);
        assertThatThrownBy(() -> service.reorder(CLINIC_ID, null))
                .isInstanceOf(InvalidClinicGalleryOrderException.class);

        verify(gallery, never()).saveOrder(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
    }

    @Test
    @DisplayName("The description is trimmed and answered with the photo")
    void updatesTheDescription() {
        when(gallery.findActiveById(CLINIC_ID, 2L)).thenReturn(Optional.of(SECOND));

        ClinicGalleryImage result = service.updateAlt(CLINIC_ID, 2L, "  Sala de espera  ");

        assertThat(result.alt()).isEqualTo("Sala de espera");
        verify(gallery).updateAlt(CLINIC_ID, 2L, "Sala de espera");
    }

    @Test
    @DisplayName("A photo of another clinic or an inactive one answers CLINIC_GALLERY_IMAGE_NOT_FOUND")
    void missingPhotoIsNotFound() {
        when(gallery.findActiveById(CLINIC_ID, 3L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.updateAlt(CLINIC_ID, 3L, "x"))
                .isInstanceOf(ClinicGalleryImageNotFoundException.class);
    }
}
