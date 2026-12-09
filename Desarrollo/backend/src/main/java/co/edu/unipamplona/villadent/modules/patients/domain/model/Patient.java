package co.edu.unipamplona.villadent.modules.patients.domain.model;

import co.edu.unipamplona.villadent.modules.patients.domain.error.InvalidPatientDataException;

/** A patient is not a user and never signs in: it is identified by a unique phone. */
public final class Patient {

    public static final String NAME_REQUIRED = "El nombre completo es obligatorio.";
    public static final String FULL_NAME_REQUIRED = "Escribe nombre y apellido.";
    public static final String PHONE_REQUIRED = "El número de celular es obligatorio.";
    public static final String PHONE_LENGTH = "El celular debe tener 10 dígitos.";
    public static final String PHONE_PREFIX = "Escribe un celular colombiano válido (empieza por 3).";

    /** The only country whose phone format is supported today (spec D4). */
    public static final String COUNTRY_CODE = "57";
    /** The only single-word name the domain accepts: it replaces the real name on deletion. */
    public static final String ANONYMIZED_NAME = "Paciente anonimizado";

    private final Long id;
    private final String fullName;
    private final String phone;
    private final boolean active;

    public Patient(Long id, String fullName, String phone, boolean active) {
        this.id = id;
        this.fullName = normalizeFullName(fullName);
        this.phone = normalizePhone(phone);
        this.active = active;
    }

    public static Patient create(String fullName, String phone) {
        return new Patient(null, fullName, phone, true);
    }

    public Patient changeActive(boolean active) {
        return new Patient(id, fullName, phone, active);
    }

    public Patient reactivate(String newFullName) {
        return new Patient(id, newFullName, phone, true);
    }

    /**
     * The only supported way to produce the anonymized row: the real name and phone are
     * replaced, the identifier survives so past appointments and reports stay intact.
     */
    public Patient anonymize(String placeholderPhone) {
        return new Patient(id, ANONYMIZED_NAME, placeholderPhone, active);
    }

    public static String normalizeFullName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            throw new InvalidPatientDataException(NAME_REQUIRED);
        }
        String normalized = fullName.trim().replaceAll("\\s+", " ");
        if (!ANONYMIZED_NAME.equals(normalized) && normalized.split(" ").length < 2) {
            throw new InvalidPatientDataException(FULL_NAME_REQUIRED);
        }
        return normalized;
    }

    public static String normalizePhone(String phone) {
        return normalizePhone(phone, COUNTRY_CODE);
    }

    /**
     * Colombia's rule is the only one this product defines (spec D4). The clinic's
     * country code is checked so a new format can never be accepted silently.
     */
    public static String normalizePhone(String phone, String countryCode) {
        if (!COUNTRY_CODE.equals(countryCode)) {
            throw new IllegalStateException("El formato de celular de este país todavía no está soportado.");
        }
        if (phone == null || phone.isBlank()) {
            throw new InvalidPatientDataException(PHONE_REQUIRED);
        }
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() != 10) {
            throw new InvalidPatientDataException(PHONE_LENGTH);
        }
        if (!digits.startsWith("3")) {
            throw new InvalidPatientDataException(PHONE_PREFIX);
        }
        return digits;
    }

    public Long id() {
        return id;
    }

    public String fullName() {
        return fullName;
    }

    public String phone() {
        return phone;
    }

    public boolean isActive() {
        return active;
    }
}
