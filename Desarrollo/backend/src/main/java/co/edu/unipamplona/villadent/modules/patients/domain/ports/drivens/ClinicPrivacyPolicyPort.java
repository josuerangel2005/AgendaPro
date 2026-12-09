package co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens;

/** The privacy policy text of the clinic selected for the current work. */
public interface ClinicPrivacyPolicyPort {

    /** Returns the policy text in force, or {@code null} when the clinic has not published one. */
    String privacyPolicy();
}
