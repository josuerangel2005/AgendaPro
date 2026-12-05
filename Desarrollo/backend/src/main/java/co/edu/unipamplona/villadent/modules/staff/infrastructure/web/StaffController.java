package co.edu.unipamplona.villadent.modules.staff.infrastructure.web;

import co.edu.unipamplona.villadent.shared.security.CurrentUser;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.ListStaffUseCase;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.RegisterStaffUseCase;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.SetStaffActiveUseCase;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.UpdateStaffUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ResendEmailVerificationUseCase;
import co.edu.unipamplona.villadent.shared.error.ForbiddenException;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ResetUserMfaUseCase;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admin staff management. Only an auxiliar reaches these endpoints (see SecurityConfig). */
@RestController
@RequestMapping("/api/v1/staff")
public class StaffController {

    private final CurrentUser currentUser;

    private final ListStaffUseCase listStaff;
    private final RegisterStaffUseCase registerStaff;
    private final UpdateStaffUseCase updateStaff;
    private final SetStaffActiveUseCase setStaffActive;
    private final ResendEmailVerificationUseCase resendEmailVerification;
    private final ResetUserMfaUseCase resetUserMfa;
    private final StaffWebMapper mapper;

    public StaffController(ListStaffUseCase listStaff, RegisterStaffUseCase registerStaff,
                           UpdateStaffUseCase updateStaff, SetStaffActiveUseCase setStaffActive,
                           ResendEmailVerificationUseCase resendEmailVerification,
                           ResetUserMfaUseCase resetUserMfa,
                           StaffWebMapper mapper, CurrentUser currentUser) {
        this.listStaff = listStaff;
        this.registerStaff = registerStaff;
        this.updateStaff = updateStaff;
        this.setStaffActive = setStaffActive;
        this.resendEmailVerification = resendEmailVerification;
        this.resetUserMfa = resetUserMfa;
        this.mapper = mapper;
        this.currentUser = currentUser;
    }

    @GetMapping
    public List<StaffResponse> list() {
        return listStaff.list().stream().map(mapper::toResponse).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public StaffResponse create(@Valid @RequestBody RegisterStaffRequest request) {
        if (request.roles().contains(Role.ADMIN)
                && !currentUser.roles().contains(Role.ADMIN.name())) {
            throw new ForbiddenException(
                    "Solo un administrador puede asignar el rol de administrador.");
        }
        return mapper.toResponse(registerStaff.register(mapper.toCommand(request)));
    }

    @PutMapping("/{id}")
    public StaffResponse update(@PathVariable Long id, @Valid @RequestBody UpdateStaffRequest request) {
        if (request.roles() != null && !currentUser.roles().contains(Role.ADMIN.name())) {
            throw new ForbiddenException("Solo un administrador puede cambiar los roles del personal.");
        }
        return mapper.toResponse(updateStaff.update(id, mapper.toCommand(request)));
    }

    @PatchMapping("/{id}/activar")
    public StaffResponse activate(@PathVariable Long id) {
        return mapper.toResponse(setStaffActive.setActive(currentUser.userId(), id, true));
    }

    @PatchMapping("/{id}/desactivar")
    public StaffResponse deactivate(@PathVariable Long id) {
        return mapper.toResponse(setStaffActive.setActive(currentUser.userId(), id, false));
    }

    /**
     * Sends the confirmation link again. The account is looked up inside the clinic of the
     * session, so another clinic's account answers 404 and an already verified one 409.
     */
    @PostMapping("/{id}/verify-email")
    public ResendEmailVerificationResponse resendEmailVerification(@PathVariable Long id) {
        return mapper.toResponse(
                resendEmailVerification.resend(id, currentUser.userId()));
    }

    /**
     * Removes the second factor of a staff member of the clinic of the session, the way
     * back in for somebody that lost the phone and the recovery codes. The account is
     * looked up inside that clinic, so another clinic's account answers 404.
     */
    @PostMapping("/{id}/mfa/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetMfa(@PathVariable Long id) {
        resetUserMfa.reset(id);
    }

}
