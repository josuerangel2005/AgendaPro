package co.edu.unipamplona.villadent.modules.dentists.infrastructure.config;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicScheduleUseCase;
import co.edu.unipamplona.villadent.modules.dentists.application.AddScheduleService;
import co.edu.unipamplona.villadent.modules.dentists.application.DentistProfileService;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ImageStorage;
import co.edu.unipamplona.villadent.modules.dentists.application.FindDentistByUserIdService;
import co.edu.unipamplona.villadent.modules.dentists.application.FindDentistService;
import co.edu.unipamplona.villadent.modules.dentists.application.ListActiveDentistsService;
import co.edu.unipamplona.villadent.modules.dentists.application.ListDentistsService;
import co.edu.unipamplona.villadent.modules.dentists.application.ListSchedulesService;
import co.edu.unipamplona.villadent.modules.dentists.application.RegisterDentistService;
import co.edu.unipamplona.villadent.modules.dentists.application.SetDentistActiveService;
import co.edu.unipamplona.villadent.modules.dentists.application.SetScheduleActiveService;
import co.edu.unipamplona.villadent.modules.dentists.application.UpdateDentistIdentityService;
import co.edu.unipamplona.villadent.modules.dentists.application.ClinicDentistUsageService;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ClinicDentistUsageUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.AddScheduleUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistByUserIdUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.FindDentistUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ListActiveDentistsUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ListDentistsUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.ListSchedulesUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.RegisterDentistUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.SetDentistActiveUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.SetScheduleActiveUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivers.UpdateDentistIdentityUseCase;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ClinicPlanPort;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ClinicZonePort;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.DentistRepository;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.FutureAppointmentQuery;
import co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ScheduleRepository;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;

@Configuration
public class DentistConfig {


    @Bean
    public DentistProfileService dentistProfileService(DentistRepository dentists, ImageStorage images) {
        return new DentistProfileService(dentists, images);
    }

    @Bean
    public RegisterDentistUseCase registerDentistUseCase(
            DentistRepository dentists,
            ScheduleRepository schedules,
            GetClinicScheduleUseCase clinicSchedules,
            ClinicPlanPort plans) {
        return new RegisterDentistService(
                dentists, schedules, clinicSchedules, TenantContext::requireClinicId, plans);
    }

    @Bean
    public ClinicDentistUsageUseCase clinicDentistUsageUseCase(DentistRepository dentists) {
        return new ClinicDentistUsageService(dentists);
    }

    @Bean
    public ListDentistsUseCase listDentistsUseCase(DentistRepository dentists) {
        return new ListDentistsService(dentists);
    }

    @Bean
    public ListActiveDentistsUseCase listActiveDentistsUseCase(DentistRepository dentists) {
        return new ListActiveDentistsService(dentists);
    }

    @Bean
    public FindDentistUseCase findDentistUseCase(DentistRepository dentists) {
        return new FindDentistService(dentists);
    }

    @Bean
    public FindDentistByUserIdUseCase findDentistByUserIdUseCase(DentistRepository dentists) {
        return new FindDentistByUserIdService(dentists);
    }

    @Bean
    public UpdateDentistIdentityUseCase updateDentistIdentityUseCase(DentistRepository dentists) {
        return new UpdateDentistIdentityService(dentists);
    }

    @Bean
    public SetDentistActiveUseCase setDentistActiveUseCase(
            DentistRepository dentists,
            FutureAppointmentQuery futureAppointments,
            Clock clock,
            ClinicZonePort zones,
            ClinicPlanPort plans) {
        return new SetDentistActiveService(dentists, futureAppointments, clock, zones, plans);
    }

    @Bean
    public AddScheduleUseCase addScheduleUseCase(
            DentistRepository dentists,
            ScheduleRepository schedules,
            GetClinicScheduleUseCase clinicSchedules) {
        return new AddScheduleService(dentists, schedules, clinicSchedules, TenantContext::requireClinicId);
    }

    @Bean
    public ListSchedulesUseCase listSchedulesUseCase(
            DentistRepository dentists,
            ScheduleRepository schedules) {
        return new ListSchedulesService(dentists, schedules);
    }

    @Bean
    public SetScheduleActiveUseCase setScheduleActiveUseCase(
            ScheduleRepository schedules,
            GetClinicScheduleUseCase clinicSchedules) {
        return new SetScheduleActiveService(schedules, clinicSchedules, TenantContext::requireClinicId);
    }
}
