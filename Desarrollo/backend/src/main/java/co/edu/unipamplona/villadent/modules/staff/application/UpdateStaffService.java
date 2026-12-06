package co.edu.unipamplona.villadent.modules.staff.application;

import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.AssistantResult;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.FindAssistantByUserIdUseCase;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.RegisterAssistantUseCase;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.SetAssistantActiveUseCase;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.UpdateAssistantIdentityUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.DentistResult;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistByUserIdUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.RegisterDentistUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.SetDentistActiveUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.UpdateDentistIdentityUseCase;
import co.edu.unipamplona.villadent.modules.staff.domain.error.InvalidStaffDataException;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.StaffSummary;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.UpdateStaffUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.FindUserUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UpdateUserIdentityUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import java.util.Optional;
import java.util.Set;
import org.springframework.transaction.annotation.Transactional;

public class UpdateStaffService implements UpdateStaffUseCase {

    private final FindUserUseCase findUser;
    private final UpdateUserIdentityUseCase updateUser;
    private final UserRepository users;
    private final FindDentistByUserIdUseCase findDentist;
    private final RegisterDentistUseCase registerDentist;
    private final UpdateDentistIdentityUseCase updateDentist;
    private final SetDentistActiveUseCase setDentistActive;
    private final FindAssistantByUserIdUseCase findAssistant;
    private final RegisterAssistantUseCase registerAssistant;
    private final UpdateAssistantIdentityUseCase updateAssistant;
    private final SetAssistantActiveUseCase setAssistantActive;

    public UpdateStaffService(FindUserUseCase findUser, UpdateUserIdentityUseCase updateUser,
                              UserRepository users,
                              FindDentistByUserIdUseCase findDentist, RegisterDentistUseCase registerDentist,
                              UpdateDentistIdentityUseCase updateDentist, SetDentistActiveUseCase setDentistActive,
                              FindAssistantByUserIdUseCase findAssistant,
                              RegisterAssistantUseCase registerAssistant,
                              UpdateAssistantIdentityUseCase updateAssistant,
                              SetAssistantActiveUseCase setAssistantActive) {
        this.findUser = findUser;
        this.updateUser = updateUser;
        this.users = users;
        this.findDentist = findDentist;
        this.registerDentist = registerDentist;
        this.updateDentist = updateDentist;
        this.setDentistActive = setDentistActive;
        this.findAssistant = findAssistant;
        this.registerAssistant = registerAssistant;
        this.updateAssistant = updateAssistant;
        this.setAssistantActive = setAssistantActive;
    }

    @Override
    @Transactional
    public StaffSummary update(Long id, UpdateStaffCommand command) {
        UserSummary current = findUser.findById(id)
                .orElseThrow(() -> new NotFoundException("No se encontró el usuario."));
        Set<Role> currentRoles = current.roles();
        Set<Role> nextRoles = command.roles() == null ? currentRoles : command.roles();
        validateRoles(nextRoles);
        boolean rolesChanged = !nextRoles.equals(currentRoles);
        if (rolesChanged && current.active() && currentRoles.contains(Role.ADMIN)
                && !nextRoles.contains(Role.ADMIN) && !users.existsOtherActiveAdmin(id)) {
            throw new ConflictException("LAST_ADMIN_CANNOT_BE_DEACTIVATED",
                    "No puedes quitar el rol de administrador al último administrador de la clínica.");
        }

        UserSummary user = updateUser.updateIdentity(id,
                new UpdateUserIdentityUseCase.UpdateUserIdentityCommand(command.name(), command.email()));
        if (rolesChanged) {
            User changed = users.changeRoles(id, nextRoles);
            user = new UserSummary(changed.id(), changed.name(), changed.email(), changed.roles(),
                    changed.isActive(), changed.isEmailVerified());
        }

        Long dentistId = null;
        String specialty = null;
        Optional<DentistResult> existingDentist = findDentist.findByUserId(id);
        if (nextRoles.contains(Role.ODONTOLOGO)) {
            String nextSpecialty = command.specialty() == null || command.specialty().isBlank()
                    ? existingDentist.map(DentistResult::specialty).orElse(null)
                    : command.specialty().trim();
            if (nextSpecialty == null) {
                throw new InvalidStaffDataException("La especialidad del odontólogo es obligatoria.");
            }
            DentistResult dentist;
            if (existingDentist.isPresent()) {
                dentist = updateDentist.updateIdentity(existingDentist.get().id(), user.name(), nextSpecialty);
            } else {
                dentist = registerDentist.register(new RegisterDentistUseCase.RegisterDentistCommand(
                        user.name(), nextSpecialty, id));
            }
            dentistId = dentist.id();
            specialty = dentist.specialty();
        } else if (existingDentist.isPresent()) {
            setDentistActive.setActive(existingDentist.get().id(), false);
        }

        Optional<AssistantResult> existingAssistant = findAssistant.findByUserId(id);
        if (nextRoles.contains(Role.AUXILIAR)) {
            AssistantResult assistant;
            if (existingAssistant.isPresent()) {
                assistant = existingAssistant.get();
            } else {
                assistant = registerAssistant.register(
                        new RegisterAssistantUseCase.RegisterAssistantCommand(user.name(), id));
            }
            updateAssistant.updateIdentity(assistant.id(), user.name());
        } else if (existingAssistant.isPresent()) {
            setAssistantActive.setActive(existingAssistant.get().id(), false);
        }

        return new StaffSummary(user.id(), user.name(), user.email(), user.roles(), user.active(),
                dentistId, specialty, user.emailVerified());
    }

    private static void validateRoles(Set<Role> roles) {
        if (roles == null || roles.isEmpty()) {
            throw new InvalidStaffDataException("Debes asignar al menos un rol.");
        }
        if (roles.contains(Role.PLATAFORMA)) {
            throw new InvalidStaffDataException(
                    "El rol PLATAFORMA no se puede asignar desde una clínica.");
        }
    }
}
