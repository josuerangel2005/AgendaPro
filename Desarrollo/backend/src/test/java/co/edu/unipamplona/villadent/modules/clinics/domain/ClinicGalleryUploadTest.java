package co.edu.unipamplona.villadent.modules.clinics.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicGalleryImageTooLargeException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicGalleryAltException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicGalleryImageException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryImage;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicGalleryUpload;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("S5: the carousel accepts JPG, PNG and WebP up to 5 MB")
class ClinicGalleryUploadTest {

    @Test
    @DisplayName("A PNG is recognized by its magic bytes, never by its name")
    void acceptsPng() {
        assertThat(ClinicGalleryUpload.of(png(32)).contentType()).isEqualTo("image/png");
    }

    @Test
    @DisplayName("A JPEG and a WebP are accepted too")
    void acceptsJpegAndWebp() {
        assertThat(ClinicGalleryUpload.of(new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff, 1})
                .contentType()).isEqualTo("image/jpeg");
        byte[] webp = new byte[16];
        webp[0] = 'R';
        webp[1] = 'I';
        webp[2] = 'F';
        webp[3] = 'F';
        webp[8] = 'W';
        webp[9] = 'E';
        webp[10] = 'B';
        webp[11] = 'P';
        assertThat(ClinicGalleryUpload.of(webp).contentType()).isEqualTo("image/webp");
    }

    @Test
    @DisplayName("A PDF answers INVALID_CLINIC_GALLERY_IMAGE")
    void rejectsPdf() {
        assertThatThrownBy(() -> ClinicGalleryUpload.of(new byte[] {'%', 'P', 'D', 'F'}))
                .isInstanceOf(InvalidClinicGalleryImageException.class);
    }

    @Test
    @DisplayName("An empty file answers INVALID_CLINIC_GALLERY_IMAGE")
    void rejectsEmpty() {
        assertThatThrownBy(() -> ClinicGalleryUpload.of(new byte[0]))
                .isInstanceOf(InvalidClinicGalleryImageException.class);
    }

    @Test
    @DisplayName("One byte over 5 MiB answers CLINIC_GALLERY_IMAGE_TOO_LARGE")
    void rejectsOversized() {
        assertThatThrownBy(() -> ClinicGalleryUpload.of(png(5 * 1024 * 1024 + 1)))
                .isInstanceOf(ClinicGalleryImageTooLargeException.class);
    }

    @Test
    @DisplayName("The description is trimmed and empty means none")
    void normalizesAlt() {
        assertThat(ClinicGalleryImage.normalizeAlt("  Fachada de la clínica ")).isEqualTo("Fachada de la clínica");
        assertThat(ClinicGalleryImage.normalizeAlt("   ")).isNull();
        assertThat(ClinicGalleryImage.normalizeAlt(null)).isNull();
    }

    @Test
    @DisplayName("A description over 160 characters answers INVALID_CLINIC_GALLERY_ALT")
    void rejectsLongAlt() {
        assertThatThrownBy(() -> ClinicGalleryImage.normalizeAlt("a".repeat(161)))
                .isInstanceOf(InvalidClinicGalleryAltException.class);
    }

    private static byte[] png(int size) {
        byte[] data = new byte[Math.max(size, 4)];
        data[0] = (byte) 0x89;
        data[1] = 'P';
        data[2] = 'N';
        data[3] = 'G';
        return data;
    }
}
