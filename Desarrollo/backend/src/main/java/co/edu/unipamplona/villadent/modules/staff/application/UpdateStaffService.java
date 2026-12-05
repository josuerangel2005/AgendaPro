package co.edu.unipamplona.villadent.modules.staff.application;

import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.AssistantResult;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.RegisterAssistantUseCase;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.UpdateAssistantIdentityUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.DentistResult;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistByUserIdUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.UpdateDentistIdentityUseCase;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.StaffSummary;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.UpdateStaffUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.FindUserUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UpdateUserIdentityUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import org.springframework.transaction.annotation.Transactional;

public class UpdateStaffService implements UpdateStaffUseCase {

    private final FindUserUseCase findUser;
    private final UpdateUserIdentityUseCase updateUser;
    private final FindDentistByUserIdUseCase findDentist;
    private final UpdateDentistIdentityUseCase updateDentist;
    private final RegisterAssistantUseCase registerAssistant;
    private final UpdateAssistantIdentityUseCase updateAssistant;

    public UpdateStaffService(FindUserUseCase findUser, UpdateUserIdentityUseCase updateUser,
                              FindDentistByUserIdUseCase findDentist, UpdateDentistIdentityUseCase updateDentist,
                              RegisterAssistantUseCase registerAssistant,
                              UpdateAssistantIdentityUseCase updateAssistant) {
        this.findUser = findUser;
        this.updateUser = updateUser;
        this.findDentist = findDentist;
        this.updateDentist = updateDentist;
        this.registerAssistant = registerAssistant;
        this.updateAssistant = updateAssistant;
    }

    @Override
    @Transactional
    public StaffSummary update(Long id, UpdateStaffCommand command) {
        UserSummary current = findUser.findById(id)
                .orElseThrow(() -> new NotFoundException("No se encontró el usuario."));
        UserSummary user = updateUser.updateIdentity(id,
                new UpdateUserIdentityUseCase.UpdateUserIdentityCommand(command.name(), command.email()));
        Long dentistId = null;
        String specialty = null;
        if (current.roles().contains(Role.ODONTOLOGO)) {
            DentistResult dentist = findDentist.findByUserId(id)
                    .orElseThrow(() -> new NotFoundException("No se encontró el odontólogo."));
            String nextSpecialty = command.specialty() == null || command.specialty().isBlank()
                    ? dentist.specialty() : command.specialty().trim();
            DentistResult updated = updateDentist.updateIdentity(dentist.id(), user.name(), nextSpecialty);
            dentistId = updated.id();
            specialty = updated.specialty();
        } else if (current.roles().contains(Role.AUXILIAR)) {
            // Renaming from the staff panel re-splits the name of her own profile and
            // keeps the photo and the description she wrote. Registering first also
            // covers an account created outside the panel, which has no profile yet.
            AssistantResult assistant = registerAssistant.register(
                    new RegisterAssistantUseCase.RegisterAssistantCommand(user.name(), id));
            updateAssistant.updateIdentity(assistant.id(), user.name());
        }
        return new StaffSummary(user.id(), user.name(), user.email(), user.roles(), user.active(),
                dentistId, specialty, user.emailVerified());
    }
}
