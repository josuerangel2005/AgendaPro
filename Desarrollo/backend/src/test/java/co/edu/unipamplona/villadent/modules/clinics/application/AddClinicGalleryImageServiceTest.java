package co.edu.unipamplona.villadent.modules.clinics.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryImageTooLargeException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryLimitReachedException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryUploadException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryRepository;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicGalleryStorage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AddClinicGalleryImageServiceTest {

    private static final long CLINIC_ID = 7L;
    private static final String URL = "https://example.test/villadent/clinics/photo.png";

    private final ClinicGalleryRepository gallery = mock(ClinicGalleryRepository.class);
    private final ClinicGalleryStorage storage = mock(ClinicGalleryStorage.class);
    private final AddClinicGalleryImageService service =
            new AddClinicGalleryImageService(gallery, storage);

    @Test
    @DisplayName("The photo is stored and appended after the current ones")
    void appendsThePhoto() {
        ClinicGalleryImage saved = new ClinicGalleryImage(11L, URL, "Fachada", 2);
        when(gallery.countActive(CLINIC_ID)).thenReturn(2L);
        when(storage.store(any(), anyString()))
                .thenReturn(new ClinicGalleryStorage.StoredImage("public-id", URL));
        when(gallery.add(CLINIC_ID, URL, "public-id", "Fachada", 2)).thenReturn(saved);

        ClinicGalleryImage result = service.add(CLINIC_ID, png(), "  Fachada  ");

        assertThat(result).isEqualTo(saved);
        verify(storage).store(any(), org.mockito.ArgumentMatchers.eq("image/png"));
        verify(gallery).add(CLINIC_ID, URL, "public-id", "Fachada", 2);
    }

    @Test
    @DisplayName("The ninth photo answers CLINIC_GALLERY_LIMIT_REACHED and never reaches storage")
    void rejectsTheNinthPhoto() {
        when(gallery.countActive(CLINIC_ID)).thenReturn(8L);

        assertThatThrownBy(() -> service.add(CLINIC_ID, png(), null))
                .isInstanceOf(ClinicGalleryLimitReachedException.class);

        verifyNoInteractions(storage);
        verify(gallery, never()).add(any(), anyString(), anyString(), anyString(), anyInt());
    }

    @Test
    @DisplayName("An oversized photo answers CLINIC_GALLERY_IMAGE_TOO_LARGE before uploading")
    void rejectsOversizedPhoto() {
        when(gallery.countActive(CLINIC_ID)).thenReturn(0L);

        assertThatThrownBy(() -> service.add(CLINIC_ID, png(5 * 1024 * 1024 + 1), null))
                .isInstanceOf(ClinicGalleryImageTooLargeException.class);

        verifyNoInteractions(storage);
    }

    @Test
    @DisplayName("A storage failure answers CLINIC_GALLERY_UPLOAD_FAILED and saves no row")
    void translatesStorageFailure() {
        when(gallery.countActive(CLINIC_ID)).thenReturn(0L);
        IllegalStateException failure = new IllegalStateException("Cloudinary is down");
        when(storage.store(any(), anyString())).thenThrow(failure);

        assertThatThrownBy(() -> service.add(CLINIC_ID, png(), null))
                .isInstanceOfSatisfying(ClinicGalleryUploadException.class, error -> {
                    assertThat(error.getErrorCode()).isEqualTo("CLINIC_GALLERY_UPLOAD_FAILED");
                    assertThat(error.getDetail()).isEqualTo("No pudimos subir la imagen. Intenta de nuevo.");
                    assertThat(error.getStatus()).isEqualTo(502);
                    assertThat(error).hasCause(failure);
                });

        verify(gallery, never()).add(any(), anyString(), anyString(), anyString(), anyInt());
    }

    private static byte[] png(int size) {
        byte[] data = new byte[Math.max(size, 4)];
        data[0] = (byte) 0x89;
        data[1] = 'P';
        data[2] = 'N';
        data[3] = 'G';
        return data;
    }

    private static byte[] png() {
        return png(16);
    }
}
