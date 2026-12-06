package co.edu.unipamplona.villadent.shared.demo;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.RegisterAssistantUseCase;
import co.edu.unipamplona.villadent.modules.assistants.domain.ports.drivers.RegisterAssistantUseCase.RegisterAssistantCommand;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.AddScheduleUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.AddScheduleUseCase.AddScheduleCommand;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.DentistResult;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ListDentistsUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ListSchedulesUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.RegisterDentistUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.RegisterDentistUseCase.RegisterDentistCommand;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.UpdateOwnDentistProfileUseCase.ProfileUpdate;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ScheduleResult;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.ListProceduresUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.ProcedureResult;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.RegisterProcedureUseCase;
import co.edu.unipamplona.villadent.modules.procedures.domain.ports.drivers.RegisterProcedureUseCase.RegisterProcedureCommand;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.ListUsersUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RegisterUserUseCase;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.RegisterUserUseCase.RegisterUserCommand;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivers.UserSummary;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import java.time.Instant;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;

/**
 * Demo-only data, mirroring the Angular prototype. It runs only with the
 * {@code demo} profile, uses the public use cases instead of SQL, and is
 * idempotent because every entity is matched by its natural key.
 */
@Component
@Profile("demo")
// Runs before DemoAppointmentSeeder, which needs these dentists and procedures.
@Order(1)
public class DemoDataSeeder implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(DemoDataSeeder.class);
    private static final String DEMO_PASSWORD = "villadent2024";
    /** The clinic working hours (S1): Monday to Friday, morning and afternoon. */
    private static final List<Shift> WEEKDAY_SHIFTS = List.of(
            new Shift(LocalTime.of(8, 0), LocalTime.of(12, 0)),
            new Shift(LocalTime.of(14, 0), LocalTime.of(18, 0)));
    /** S1: Sunday, morning only; Saturday is closed and gets no shift at all. */
    private static final Shift SUNDAY_SHIFT = new Shift(LocalTime.of(8, 0), LocalTime.of(13, 0));
    private static final int[] WEEKDAYS = {1, 2, 3, 4, 5};
    private static final int SUNDAY = 7;
    private static final List<DemoProcedure> PROCEDURES = List.of(
            new DemoProcedure("Limpieza", 30),
            new DemoProcedure("Calza (resina)", 45),
            new DemoProcedure("Valoración", 30),
            new DemoProcedure("Exodoncia", 60),
            new DemoProcedure("Instalación de brackets", 90));

    private final RegisterUserUseCase registerUser;
    private final UserRepository userRepository;
    private final ListUsersUseCase listUsers;
    private final RegisterAssistantUseCase registerAssistant;
    private final RegisterDentistUseCase registerDentist;
    private final ListDentistsUseCase listDentists;
    private final AddScheduleUseCase addSchedule;
    private final ListSchedulesUseCase listSchedules;
    private final RegisterProcedureUseCase registerProcedure;
    private final ListProceduresUseCase listProcedures;
    private final ClinicRepository clinics;
    private final DemoClinicSelector selector;
    private final TransactionTemplate transactions;

    public DemoDataSeeder(
            RegisterUserUseCase registerUser,
            UserRepository userRepository,
            ListUsersUseCase listUsers,
            RegisterAssistantUseCase registerAssistant,
            RegisterDentistUseCase registerDentist,
            ListDentistsUseCase listDentists,
            AddScheduleUseCase addSchedule,
            ListSchedulesUseCase listSchedules,
            RegisterProcedureUseCase registerProcedure,
            ListProceduresUseCase listProcedures,
            ClinicRepository clinics,
            DemoClinicSelector selector,
            TransactionTemplate transactions) {
        this.registerUser = registerUser;
        this.userRepository = userRepository;
        this.listUsers = listUsers;
        this.registerAssistant = registerAssistant;
        this.registerDentist = registerDentist;
        this.listDentists = listDentists;
        this.addSchedule = addSchedule;
        this.listSchedules = listSchedules;
        this.registerProcedure = registerProcedure;
        this.listProcedures = listProcedures;
        this.clinics = clinics;
        this.selector = selector;
        this.transactions = transactions;
    }

    @Override
    public void run(ApplicationArguments args) {
        for (Clinic clinic : selector.select()) {
            TenantContext.runWith(clinic.id(), () -> transactions.executeWithoutResult(
                    status -> seed(clinics.findSchedule(clinic.id()))));
        }
    }

    /**
     * Seeds one clinic, which may not be open every day the demo week uses: the
     * shifts it does not attend are skipped instead of failing the whole startup.
     */
    private void seed(ClinicSchedule clinicSchedule) {
        UserSummary auxiliar = ensureUser(
                "Ana María Rueda", "ana@villadent.co", Set.of(Role.AUXILIAR, Role.ADMIN));
        ensureAssistantProfile(auxiliar);
        UserSummary reception = ensureUser(
                "Recepción Villadent", "recepcion@villadent.co", Set.of(Role.AUXILIAR));
        ensureAssistantProfile(reception);
        UserSummary dentistUser = ensureUser(
                "Laura Villamizar", "laura@villadent.co", Set.of(Role.ODONTOLOGO));

        DentistResult laura = ensureDentist(
                "Laura", "Villamizar", "Odontología general", dentistUser.id());
        DentistResult andres = ensureDentist("Andrés", "Peña", "Ortodoncia", null);
        DentistResult camila = ensureDentist("Camila", "Ortiz", "Cirugía oral", null);

        ensureSchedules(laura, clinicSchedule);
        ensureSchedules(andres, clinicSchedule);
        ensureSchedules(camila, clinicSchedule);

        for (DemoProcedure procedure : PROCEDURES) {
            ensureProcedure(procedure);
        }
        LOG.info("Demo data ready (auxiliar: {})", auxiliar.email());
    }

    private UserSummary ensureUser(String name, String email, Set<Role> roles) {
        UserSummary user = listUsers.list().stream()
                .filter(existing -> existing.email().equals(email))
                .findFirst()
                .orElseGet(() -> registerUser.register(
                        new RegisterUserCommand(name, email, DEMO_PASSWORD, roles)));
        if (user.emailVerified()) {
            return user;
        }
        // Demo accounts must be usable without opening a mailbox: they are born verified.
        var verified = userRepository.save(
                userRepository.findById(user.id()).orElseThrow().markEmailVerified(Instant.now()));
        return new UserSummary(verified.id(), verified.name(), verified.email(), verified.roles(),
                verified.isActive(), verified.isEmailVerified());
    }

    /**
     * The demo auxiliar needs her profile for «Nuestro equipo» on the public landing;
     * registering twice is a no-op, so restarting the demo keeps a single profile.
     */
    private void ensureAssistantProfile(UserSummary user) {
        registerAssistant.register(new RegisterAssistantCommand(user.name(), user.id()));
    }

    private DentistResult ensureDentist(String firstName, String surname, String specialty, Long userId) {
        String name = firstName + " " + surname;
        return listDentists.list().stream()
                .filter(dentist -> dentist.name().equals(name))
                .findFirst()
                .orElseGet(() -> registerDentist.register(
                        new RegisterDentistCommand(name, specialty, userId,
                                new ProfileUpdate(firstName, null, surname, null,
                                        List.of("Profesional en Odontología"), "Atiende con cita previa en la clínica."))));
    }

    private void ensureSchedules(DentistResult dentist, ClinicSchedule clinicSchedule) {
        List<ScheduleResult> existing = listSchedules.listByDentist(dentist.id());
        for (int day : WEEKDAYS) {
            for (Shift shift : WEEKDAY_SHIFTS) {
                ensureShift(dentist, day, shift, existing, clinicSchedule);
            }
        }
        ensureShift(dentist, SUNDAY, SUNDAY_SHIFT, existing, clinicSchedule);
    }

    /**
     * Adds the shift only when the dentist does not have it yet, so running twice adds nothing,
     * and only when the clinic itself attends those hours: a shift outside the clinic hours
     * is rejected by the domain, and a demo seed must never abort the startup of a clinic
     * that closes a day the demo week uses.
     */
    private void ensureShift(DentistResult dentist, int day, Shift shift,
            List<ScheduleResult> existing, ClinicSchedule clinicSchedule) {
        if (!clinicSchedule.allows(day, shift.start(), shift.end())) {
            LOG.debug("Clinic does not attend day {} between {} and {}: demo shift skipped",
                    day, shift.start(), shift.end());
            return;
        }
        boolean present = existing.stream().anyMatch(schedule ->
                schedule.dayOfWeek() == day
                        && schedule.start().equals(shift.start())
                        && schedule.end().equals(shift.end()));
        if (!present) {
            addSchedule.add(new AddScheduleCommand(dentist.id(), day, shift.start(), shift.end()));
        }
    }

    private void ensureProcedure(DemoProcedure procedure) {
        boolean present = listProcedures.list().stream()
                .anyMatch(candidate -> candidate.name().equals(procedure.name()));
        if (!present) {
            registerProcedure.register(
                    new RegisterProcedureCommand(procedure.name(), procedure.durationMinutes()));
        }
    }

    private record Shift(LocalTime start, LocalTime end) {
    }

    private record DemoProcedure(String name, int durationMinutes) {
    }
}
