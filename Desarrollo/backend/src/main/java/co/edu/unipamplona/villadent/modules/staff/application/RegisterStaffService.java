package co.edu.unipamplona.villadent.modules.staff.application;

import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.RegisterAssistantUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.DentistResult;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.RegisterDentistUseCase;
import co.edu.unipamplona.villadent.modules.staff.domain.error.InvalidStaffDataException;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.RegisterStaffUseCase;
import co.edu.unipamplona.villadent.modules.staff.domain.ports.drivers.StaffSummary;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RegisterUserUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the staff account and, in the same transaction, the record of its role: a
 * dentist for an odontólogo and a profile for an auxiliar, who never gets a dentist
 * record (CP-RF13-02). A failure while creating that record rolls the user back.
 */
public class RegisterStaffService implements RegisterStaffUseCase {

    private final RegisterUserUseCase registerUser;
    private final RegisterDentistUseCase registerDentist;
    private final RegisterAssistantUseCase registerAssistant;

    public RegisterStaffService(RegisterUserUseCase registerUser, RegisterDentistUseCase registerDentist,
                                RegisterAssistantUseCase registerAssistant) {
        this.registerUser = registerUser;
        this.registerDentist = registerDentist;
        this.registerAssistant = registerAssistant;
    }

    @Override
    @Transactional
    public StaffSummary register(RegisterStaffCommand command) {
        boolean isDentist = command.roles().contains(Role.ODONTOLOGO);
        boolean isAssistant = command.roles().contains(Role.AUXILIAR);
        String specialty = isDentist ? requireSpecialty(command.specialty()) : null;
        UserSummary user = registerUser.register(new RegisterUserUseCase.RegisterUserCommand(
                command.name(), command.email(), command.password(), command.roles()));
        Long dentistId = null;
        String dentistSpecialty = null;
        if (isDentist) {
            DentistResult dentist = registerDentist.register(new RegisterDentistUseCase.RegisterDentistCommand(
                    user.name(), specialty, user.id()));
            dentistId = dentist.id();
            dentistSpecialty = dentist.specialty();
        } else if (isAssistant) {
            registerAssistant.register(new RegisterAssistantUseCase.RegisterAssistantCommand(
                    user.name(), user.id()));
        }
        return new StaffSummary(user.id(), user.name(), user.email(), user.roles(), user.active(),
                dentistId, dentistSpecialty, user.emailVerified());
    }

    static String requireSpecialty(String specialty) {
        if (specialty == null || specialty.isBlank()) {
            throw new InvalidStaffDataException("La especialidad del odontólogo es obligatoria.");
        }
        return specialty.trim();
    }
}
