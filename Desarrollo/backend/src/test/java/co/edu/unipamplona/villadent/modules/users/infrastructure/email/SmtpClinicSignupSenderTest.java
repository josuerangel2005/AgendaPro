package co.edu.unipamplona.villadent.modules.users.infrastructure.email;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import co.edu.unipamplona.villadent.shared.email.EmailBrand;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * The confirmation mail mixes operator-typed values (clinic name, slug, admin name) with
 * fixed HTML, so it must escape every value before it reaches the body.
 */
class SmtpClinicSignupSenderTest {

    private final SmtpClinicSignupSender sender =
            new SmtpClinicSignupSender(null, null, "http://localhost:4200/registro/confirmar");

    @Test
    @DisplayName("CP-RF18-02: el nombre de la clínica no puede inyectar HTML en el correo")
    void escapesClinicNameInHtmlBody() {
        String body = sender.htmlBody(
                EmailBrand.agendapro(),
                "Ana Pérez",
                "<a href=\"https://evil\">x</a>",
                "clinica-evil",
                "http://localhost:4200/registro/confirmar?token=abc");

        assertFalse(body.contains("<a href=\"https://evil\""),
                "El nombre de la clínica llegó sin escapar al cuerpo HTML.");
        assertTrue(body.contains("&lt;a href=&quot;https://evil&quot;&gt;x&lt;/a&gt;"),
                "El nombre de la clínica debe aparecer escapado en el cuerpo HTML.");
    }

    @Test
    @DisplayName("CP-RF18-02: el cuerpo HTML no anida un párrafo dentro de otro")
    void doesNotNestParagraphs() {
        String body = sender.htmlBody(
                EmailBrand.agendapro(),
                "Ana Pérez",
                "Clínica Sonrisa",
                "clinica-sonrisa",
                "http://localhost:4200/registro/confirmar?token=abc");

        assertFalse(body.contains("<p style=\"margin:0 0 24px;\"><p"),
                "El cuerpo HTML no debe anidar <p> dentro de <p>.");
        assertFalse(body.contains("</p></p>"),
                "El cuerpo HTML no debe cerrar dos <p> seguidos.");
    }

    @Test
    @DisplayName("CP-RF18-02: el nombre del administrador viaja escapado una sola vez")
    void escapesAdminNameOnce() {
        String body = sender.htmlBody(
                EmailBrand.agendapro(),
                "Ana <b>",
                "Clínica Sonrisa",
                "clinica-sonrisa",
                "http://localhost:4200/registro/confirmar?token=abc");

        assertTrue(body.contains("Ana &lt;b&gt;"),
                "El nombre del administrador debe aparecer escapado.");
        assertFalse(body.contains("Ana &amp;lt;b&amp;gt;"),
                "El nombre del administrador no debe escaparse dos veces.");
    }
}
