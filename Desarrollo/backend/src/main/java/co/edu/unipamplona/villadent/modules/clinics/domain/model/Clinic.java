package co.edu.unipamplona.villadent.modules.clinics.domain.model;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

public record Clinic(
        Long id,
        ClinicSlug slug,
        String name,
        String shortName,
        String address,
        String phone,
        String whatsapp,
        String timeZone,
        String countryCode,
        boolean active,
        Instant deletedAt,
        ClinicPlan plan,
        LocalDate planExpiresOn) {

    /** Days before the expiry on which the clinic starts seeing the renewal notice (S5). */
    private static final int EXPIRING_SOON_DAYS = 7;

    public Clinic {
        if (slug == null) {
            throw new IllegalArgumentException("El identificador de la clínica es obligatorio.");
        }
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("El nombre de la clínica es obligatorio.");
        }
        if (shortName == null || shortName.isBlank()) {
            throw new IllegalArgumentException("El nombre corto de la clínica es obligatorio.");
        }
        if (timeZone == null || timeZone.isBlank()) {
            throw new IllegalArgumentException("La zona horaria de la clínica es obligatoria.");
        }
        if (countryCode == null || countryCode.isBlank()) {
            throw new IllegalArgumentException("El código de país de la clínica es obligatorio.");
        }
        if (plan == null) {
            throw new IllegalArgumentException("El plan de la clínica es obligatorio.");
        }
    }

    /**
     * The plan that actually applies today (RF19, S5): a Pro plan whose expiry already
     * passed falls back to Gratis without any scheduler, because the effective plan is
     * computed on every read from the stored plan and the clinic's calendar.
     */
    public ClinicPlan effectivePlan(Clock clock) {
        if (plan == ClinicPlan.PRO && isExpired(today(clock))) {
            return ClinicPlan.GRATIS;
        }
        return plan;
    }

    /**
     * True while a Pro plan is seven days or less away from its expiry and still valid
     * (S5): the clinic's administrator sees the renewal notice in that window.
     */
    public boolean isExpiringSoon(Clock clock) {
        if (planExpiresOn == null || effectivePlan(clock) != ClinicPlan.PRO) {
            return false;
        }
        LocalDate today = today(clock);
        return !today.isBefore(planExpiresOn.minusDays(EXPIRING_SOON_DAYS))
                && !today.isAfter(planExpiresOn);
    }

    private boolean isExpired(LocalDate today) {
        return planExpiresOn != null && today.isAfter(planExpiresOn);
    }

    /** Expiry is a calendar date of the clinic, not of the server. */
    private LocalDate today(Clock clock) {
        return LocalDate.now(clock.withZone(ZoneId.of(timeZone)));
    }
}
