package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

public interface RemoveClinicGalleryImageUseCase {

    void remove(Long clinicId, long imageId);
}
