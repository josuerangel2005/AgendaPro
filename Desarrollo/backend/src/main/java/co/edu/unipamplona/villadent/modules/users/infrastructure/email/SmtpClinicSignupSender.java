package co.edu.unipamplona.villadent.modules.users.infrastructure.email;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicSignupSender;
import co.edu.unipamplona.villadent.modules.users.infrastructure.clinics.EffectiveMailbox;
import co.edu.unipamplona.villadent.shared.email.BrandedEmail;
import co.edu.unipamplona.villadent.shared.email.EmailBrand;
import co.edu.unipamplona.villadent.shared.email.EmailDeliveryException;
import co.edu.unipamplona.villadent.shared.email.EmailMailbox;
import co.edu.unipamplona.villadent.shared.email.SmtpEmailClient;

/**
 * Sends the confirmation link of a public signup through the mailbox that can write for
 * the new clinic: its own when it has one, the platform one otherwise (a clinic registered
 * from the public site has none yet).
 *
 * <p>The message has the platform identity, because the clinic still has no logo, colors
 * or name of its own to show. Two bodies travel in one message: a plain-text one and an
 * HTML one with the button «Confirmar mi correo» plus the same link written out.
 */
public class SmtpClinicSignupSender implements ClinicSignupSender {

    static final String SUBJECT = "Confirma tu clínica en AgendaPro";

    /** Neither the clinic nor the platform has a mailbox, so the link cannot leave. */
    static final String MISSING_MAILBOX =
            "La clínica no tiene un buzón de correo activo. Intenta de nuevo en unos minutos.";

    private final SmtpEmailClient client;
    private final EffectiveMailbox mailboxes;
    private final String signupUrl;

    public SmtpClinicSignupSender(
            SmtpEmailClient client, EffectiveMailbox mailboxes, String signupUrl) {
        this.client = client;
        this.mailboxes = mailboxes;
        this.signupUrl = signupUrl;
    }

    @Override
    public void sendConfirmation(
            Long clinicId,
            String recipientEmail,
            String adminName,
            String clinicName,
            String slug,
            String rawToken) {
        EmailMailbox mailbox = mailboxes.forClinic(clinicId)
                .orElseThrow(() -> new EmailDeliveryException(MISSING_MAILBOX));
        EmailBrand brand = EmailBrand.agendapro();
        String link = link(rawToken);
        client.send(
                mailbox,
                recipientEmail,
                SUBJECT,
                textBody(adminName, clinicName, slug, link),
                htmlBody(brand, adminName, clinicName, slug, link),
                brand.inlineImages());
    }

    /** The plain-text alternative: the same link, for a client that renders no HTML. */
    String textBody(String adminName, String clinicName, String slug, String link) {
        return """
                Hola %s:

                Recibimos el registro de %s en AgendaPro. Para activar la cuenta y publicar
                la clínica en %s, abre este enlace:

                %s

                El enlace vence en 24 horas y sirve una sola vez. Si no esperabas este mensaje,
                ignóralo."""
                .formatted(adminName, clinicName, slug, link);
    }

    /** The HTML body: the confirmation as a button, and the same link written out below. */
    String htmlBody(
            EmailBrand brand, String adminName, String clinicName, String slug, String link) {
        String content = BrandedEmail.greeting(adminName)
                + BrandedEmail.paragraph(
                        "Recibimos el registro de " + BrandedEmail.escape(clinicName)
                                + " en AgendaPro. Para activar la cuenta y publicar la clínica en "
                                + BrandedEmail.escape(slug) + ", confirma tu correo.")
                + BrandedEmail.button(brand, "Confirmar mi correo", link)
                + BrandedEmail.fallbackLink(brand, link)
                + BrandedEmail.note(brand,
                        "El enlace vence en 24 horas y sirve una sola vez. Si no esperabas este "
                                + "mensaje, ignóralo.");
        return BrandedEmail.html(
                brand, "Confirma el registro de tu clínica en AgendaPro.", content);
    }

    private String link(String rawToken) {
        String separator = signupUrl.contains("?") ? "&" : "?";
        return signupUrl + separator + "token=" + rawToken;
    }
}
