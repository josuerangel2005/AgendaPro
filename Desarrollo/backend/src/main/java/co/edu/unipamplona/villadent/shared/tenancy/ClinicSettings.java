package co.edu.unipamplona.villadent.shared.tenancy;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ReminderTimes;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import co.edu.unipamplona.villadent.shared.clock.ClockConfig;
import java.time.Clock;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Optional;
import org.springframework.stereotype.Component;

/**
 * Reads the rules of the clinic selected for the current work and exposes them
 * through the ports each module's application layer may depend on.
 *
 * <p>The application layer cannot import {@code shared}, so every module declares
 * a small driven port and this component implements all of them. Without a
 * selected clinic it falls back to the legacy Villadent values, which only
 * non-request work without a clinic (tests, tooling) reaches.
 */
@Component
public class ClinicSettings implements
        co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicZonePort,
        co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ClinicZonePort,
        co.edu.unipamplona.villadent.modules.reports.domain.ports.drivens.ClinicZonePort,
        co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ClinicReminderPolicyPort,
        co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.ClinicCountryPort,
        co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.ClinicPrivacyPolicyPort,
        co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivens.ClinicPlanPort,
        co.edu.unipamplona.villadent.modules.dentists.domain.ports.drivens.ClinicPlanPort {

    private static final String DEFAULT_COUNTRY_CODE = "57";

    private final ClinicRepository clinics;
    private final Clock clock;

    public ClinicSettings(ClinicRepository clinics, Clock clock) {
        this.clinics = clinics;
        this.clock = clock;
    }

    @Override
    public Integer appointmentLimit() {
        return currentClinic()
                .map(clinic -> clinic.effectivePlan(clock).appointmentLimit())
                .orElse(null);
    }

    @Override
    public Integer dentistLimit() {
        return currentClinic()
                .map(clinic -> clinic.effectivePlan(clock).dentistLimit())
                .orElse(null);
    }

    @Override
    public void lockForDentistLimit() {
        TenantContext.currentClinicId().ifPresent(clinics::lockForUpdate);
    }

    @Override
    public boolean isActive() {
        return currentClinic().map(Clinic::active).orElse(true);
    }

    @Override
    public ZoneId zone() {
        return currentClinic()
                .map(clinic -> ZoneId.of(clinic.timeZone()))
                .orElse(ClockConfig.ZONE);
    }

    @Override
    public LocalTime dayBefore() {
        return reminderTimes().dayBefore();
    }

    @Override
    public LocalTime sameDay() {
        return reminderTimes().sameDay();
    }

    @Override
    public String countryCode() {
        return currentClinic()
                .map(Clinic::countryCode)
                .orElse(DEFAULT_COUNTRY_CODE);
    }

    @Override
    public String privacyPolicy() {
        return TenantContext.currentClinicId()
                .map(clinics::findPrivacyPolicy)
                .orElse(null);
    }

    @Override
    public boolean hasConfirmationTemplate() {        return TenantContext.currentClinicId()
                .flatMap(clinics::findWhatsAppCredentials)
                .map(credentials -> credentials.confirmationTemplate() != null
                        && !credentials.confirmationTemplate().isBlank())
                .orElse(false);
    }

    private ReminderTimes reminderTimes() {
        return TenantContext.currentClinicId()
                .map(clinics::findReminderTimes)
                .orElseGet(ReminderTimes::defaults);
    }

    private Optional<Clinic> currentClinic() {
        return TenantContext.currentClinicId().flatMap(clinics::findById);
    }
}
