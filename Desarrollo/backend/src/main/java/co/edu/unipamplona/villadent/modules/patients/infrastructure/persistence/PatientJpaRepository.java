package co.edu.unipamplona.villadent.modules.patients.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PatientJpaRepository extends JpaRepository<PatientJpaEntity, Long> {

    Optional<PatientJpaEntity> findByPhone(String phone);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            UPDATE recordatorios r SET ultimo_error = NULL
             FROM citas c
             WHERE r.id_clinica = :clinicId AND c.id_clinica = r.id_clinica
               AND r.id_cita = c.id_cita AND c.id_paciente = :patientId AND r.ultimo_error IS NOT NULL
            """, nativeQuery = true)
    void clearReminderDiagnostics(@Param("clinicId") Long clinicId, @Param("patientId") Long patientId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select patient from PatientJpaEntity patient where patient.phone = :phone")
    Optional<PatientJpaEntity> findByPhoneForUpdate(@Param("phone") String phone);

    @Modifying
    @Query(value = """
            INSERT INTO pacientes (nombre_completo, telefono, activo, id_clinica)
            VALUES (:fullName, :phone, true, :clinicId)
            ON CONFLICT (id_clinica, telefono) DO NOTHING
            """, nativeQuery = true)
    void insertIfAbsent(
            @Param("fullName") String fullName,
            @Param("phone") String phone,
            @Param("clinicId") Long clinicId);
}
