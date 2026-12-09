package co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.patients.domain.model.DataAuthorization;
import java.util.List;

public interface PatientDataAuthorizationRepository {

    DataAuthorization save(DataAuthorization authorization);

    List<DataAuthorization> findByPatientId(Long patientId);
}
