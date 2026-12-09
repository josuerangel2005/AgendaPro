package co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers;

public interface DeletePatientDataUseCase {

    DeletePatientDataResult delete(String token);

    record DeletePatientDataResult(boolean deleted) {
    }
}
