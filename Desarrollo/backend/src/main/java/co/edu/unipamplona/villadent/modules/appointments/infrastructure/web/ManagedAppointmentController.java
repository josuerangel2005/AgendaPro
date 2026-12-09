package co.edu.unipamplona.villadent.modules.appointments.infrastructure.web;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.DeletePatientDataUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ManageAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.infrastructure.persistence.ManagedAppointmentClinicResolver;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The manage link belongs to the clinic stored on the appointment row (spec AD3).
 * The clinic is resolved before the transactional use case so the Hibernate
 * session opens with the right tenant, for any clinic.
 */
@RestController
@RequestMapping("/api/v1/public/appointments/manage")
public class ManagedAppointmentController {

    private final ManageAppointmentUseCase manageAppointment;
    private final DeletePatientDataUseCase deletePatientData;
    private final ManagedAppointmentClinicResolver clinicResolver;

    public ManagedAppointmentController(
            ManageAppointmentUseCase manageAppointment,
            DeletePatientDataUseCase deletePatientData,
            ManagedAppointmentClinicResolver clinicResolver) {
        this.manageAppointment = manageAppointment;
        this.deletePatientData = deletePatientData;
        this.clinicResolver = clinicResolver;
    }

    @GetMapping("/{token}")
    public ResponseEntity<ManagedAppointmentResponse> view(@PathVariable String token) {
        return inClinicOf(token,
                () -> ResponseEntity.ok(ManagedAppointmentResponse.from(manageAppointment.view(token))));
    }

    @PostMapping("/{token}/confirm")
    public ResponseEntity<ManagedAppointmentResponse> confirm(@PathVariable String token) {
        return inClinicOf(token,
                () -> ResponseEntity.ok(ManagedAppointmentResponse.from(manageAppointment.confirm(token))));
    }

    @PostMapping("/{token}/cancel")
    public ResponseEntity<ManagedAppointmentResponse> cancel(@PathVariable String token) {
        return inClinicOf(token,
                () -> ResponseEntity.ok(ManagedAppointmentResponse.from(manageAppointment.cancel(token))));
    }

    @PostMapping("/{token}/reschedule")
    public ResponseEntity<ManagedAppointmentResponse> reschedule(
            @PathVariable String token,
            @Valid @RequestBody RescheduleAppointmentRequest request) {
        return inClinicOf(token, () -> ResponseEntity.ok(ManagedAppointmentResponse.from(
                manageAppointment.reschedule(token, request.date(), request.time()))));
    }

    @PostMapping("/{token}/delete-data")
    public ResponseEntity<DeletePatientDataResponse> deleteData(@PathVariable String token) {
        return TenantContext.callWith(clinicResolver.requireClinic(token),
                () -> ResponseEntity.ok(new DeletePatientDataResponse(
                        deletePatientData.delete(token).deleted())));
    }

    private ResponseEntity<ManagedAppointmentResponse> inClinicOf(
            String token, java.util.function.Supplier<ResponseEntity<ManagedAppointmentResponse>> action) {
        return TenantContext.callWith(clinicResolver.requireClinic(token), action);
    }
}
