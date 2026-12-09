package co.edu.unipamplona.villadent.modules.patients.domain.model;

import java.time.Instant;

/**
 * The authorization a patient grants to process their personal data. One record is
 * kept per booking: the history is append-only, so a clinic can always prove when,
 * with which policy version and for which channel the patient accepted.
 */
public final class DataAuthorization {

    private static final int POLICY_VERSION_LENGTH = 12;

    private final Long id;
    private final Long patientId;
    private final Long appointmentId;
    private final boolean whatsapp;
    private final String policyVersion;
    private final Instant grantedAt;

    public DataAuthorization(
            Long id,
            Long patientId,
            Long appointmentId,
            boolean whatsapp,
            String policyVersion,
            Instant grantedAt) {
        if (patientId == null) {
            throw new IllegalArgumentException("La autorización debe apuntar a un paciente.");
        }
        if (appointmentId == null) {
            throw new IllegalArgumentException("La autorización debe apuntar a una cita.");
        }
        if (policyVersion == null || policyVersion.length() != POLICY_VERSION_LENGTH) {
            throw new IllegalArgumentException("La versión de la política debe tener 12 caracteres.");
        }
        if (grantedAt == null) {
            throw new IllegalArgumentException("La autorización debe registrar el momento en que se otorgó.");
        }
        this.id = id;
        this.patientId = patientId;
        this.appointmentId = appointmentId;
        this.whatsapp = whatsapp;
        this.policyVersion = policyVersion;
        this.grantedAt = grantedAt;
    }

    public static DataAuthorization granted(
            Long patientId, Long appointmentId, boolean whatsapp, String policyVersion, Instant grantedAt) {
        return new DataAuthorization(null, patientId, appointmentId, whatsapp, policyVersion, grantedAt);
    }

    public Long id() {
        return id;
    }

    public Long patientId() {
        return patientId;
    }

    public Long appointmentId() {
        return appointmentId;
    }

    public boolean whatsapp() {
        return whatsapp;
    }

    public String policyVersion() {
        return policyVersion;
    }

    public Instant grantedAt() {
        return grantedAt;
    }
}
