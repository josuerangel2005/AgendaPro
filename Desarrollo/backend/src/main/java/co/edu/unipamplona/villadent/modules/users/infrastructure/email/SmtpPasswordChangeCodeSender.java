package co.edu.unipamplona.villadent.modules.users.infrastructure.email;

import co.edu.unipamplona.villadent.modules.users.domain.model.PasswordChangeCode;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordChangeCodeSender;
import co.edu.unipamplona.villadent.modules.users.infrastructure.clinics.EffectiveMailbox;
import co.edu.unipamplona.villadent.shared.email.BrandedEmail;
import co.edu.unipamplona.villadent.shared.email.EmailBrand;
import co.edu.unipamplona.villadent.shared.email.EmailDeliveryException;
import co.edu.unipamplona.villadent.shared.email.EmailMailbox;
import co.edu.unipamplona.villadent.shared.email.SmtpEmailClient;

/**
 * Sends the six-digit change-password code through the effective mailbox of the clinic of
 * the account, exactly like the reset mail: the mailbox of the clinic when it is active,
 * or the mailbox of the platform when the clinic has none. The identity of the message —
 * logo, name and colors — comes from {@link EmailBrands}: the clinic of the account, or
 * AgendaPro in black and white for the platform administrator.
 *
 * <p>Two bodies travel in one message: a plain-text one and an HTML one with the same
 * code and its ten-minute validity.
 */
public class SmtpPasswordChangeCodeSender implements PasswordChangeCodeSender {

    static final String SUBJECT = "Tu código para cambiar tu contraseña";

    private final SmtpEmailClient client;
    private final EffectiveMailbox mailboxes;
    private final EmailBrands brands;

    public SmtpPasswordChangeCodeSender(
            SmtpEmailClient client, EffectiveMailbox mailboxes, EmailBrands brands) {
        this.client = client;
        this.mailboxes = mailboxes;
        this.brands = brands;
    }

    @Override
    public void sendCode(User user, String rawCode) {
        EmailMailbox mailbox = mailboxes.forClinic(user.clinicId())
                .orElseThrow(() -> new EmailDeliveryException(SmtpPasswordResetSender.MISSING_MAILBOX));
        EmailBrand brand = brands.forUser(user);
        client.send(
                mailbox,
                user.email(),
                SUBJECT,
                textBody(user, rawCode),
                htmlBody(brand, user, rawCode),
                brand.inlineImages());
    }

    /** The plain-text alternative, for a client that renders no HTML. */
    String textBody(User user, String rawCode) {
        return """
                Hola %s:

                Tu código para cambiar tu contraseña es: %s

                Vence en %d minutos y sirve una sola vez. Si no lo pediste, ignora este mensaje."""
                .formatted(user.name(), rawCode, PasswordChangeCode.VALIDITY.toMinutes());
    }

    /**
     * The HTML body: the code inside a highlighted box, with the validity in the closing
     * note. The identity of the mail comes from {@link BrandedEmail}.
     */
    String htmlBody(EmailBrand brand, User user, String rawCode) {
        String content = BrandedEmail.greeting(user.name())
                + BrandedEmail.paragraph("Tu código para cambiar tu contraseña es:")
                + BrandedEmail.paragraph(
                        "<span style=\"display:inline-block;padding:14px 24px;font-family:"
                                + "Arial,Helvetica,sans-serif;font-size:30px;font-weight:bold;"
                                + "letter-spacing:8px;color:" + EmailBrand.INK + ";background-color:"
                                + brand.accent() + ";border-radius:10px;\">" + rawCode + "</span>")
                + BrandedEmail.note(brand, "El código vence en "
                        + PasswordChangeCode.VALIDITY.toMinutes()
                        + " minutos y sirve una sola vez. Si no lo pediste, ignora este mensaje.");
        return BrandedEmail.html(
                brand, "Tu código para cambiar tu contraseña de AgendaPro.", content);
    }
}
