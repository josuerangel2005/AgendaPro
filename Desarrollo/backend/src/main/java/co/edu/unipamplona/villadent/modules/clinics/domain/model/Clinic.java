package co.edu.unipamplona.villadent.modules.clinics.domain.model;

import java.time.Instant;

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
        Instant deletedAt) {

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
    }
}
