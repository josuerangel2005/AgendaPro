package co.edu.unipamplona.villadent.modules.appointments.application;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ClinicAppointmentUsageUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.AppointmentRepository;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort;
import java.time.Clock;
import java.time.LocalDate;

/**
 * Counts the appointments of the current calendar month in the clinic's time zone.
 *
 * <p>The rule (documented for RF19): an appointment counts when its date falls in the
 * month, whether it is pending, confirmed, rescheduled or attended; only cancelled ones
 * are excluded, because they no longer occupy the clinic's agenda.
 */
public class ClinicAppointmentUsageService implements ClinicAppointmentUsageUseCase {

    private final AppointmentRepository appointments;
    private final Clock clock;
    private final ClinicZonePort zones;

    public ClinicAppointmentUsageService(
            AppointmentRepository appointments,
            Clock clock,
            ClinicZonePort zones) {
        this.appointments = appointments;
        this.clock = clock;
        this.zones = zones;
    }

    @Override
    public long appointmentsThisMonth() {
        LocalDate today = LocalDate.now(clock.withZone(zones.zone()));
        return appointments.countInMonth(
                today.withDayOfMonth(1), today.withDayOfMonth(today.lengthOfMonth()));
    }
}
