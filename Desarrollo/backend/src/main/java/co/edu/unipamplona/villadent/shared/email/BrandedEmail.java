package co.edu.unipamplona.villadent.shared.email;

/**
 * The layout every transactional mail of the project wears, painted with the palette of
 * its {@link EmailBrand}: the header with the logo and the name, the white card with the
 * strong colour on top, the button, the fallback link and the note.
 *
 * <p>Inline styles and tables only: a mail client drops a stylesheet of its own, and
 * Outlook needs the table to keep the shape. The logo travels inside the message as an
 * inline image, so it shows even when the reader's client refuses remote images.
 */
public final class BrandedEmail {

    private static final String FONT = "Arial,Helvetica,sans-serif";
    private static final String INK = EmailBrand.INK;
    private static final String MUTED = "#6b7177";
    private static final String PAGE = "#f4f4f5";
    private static final String CARD = "#ffffff";

    private BrandedEmail() {
    }

    /**
     * The whole message: a header with the logo and the name of the brand, the caller's
     * content inside the white card, and the footer.
     *
     * @param preheader the line a client shows next to the subject, before the body
     * @param content   the body of the mail, already rendered as HTML
     */
    public static String html(EmailBrand brand, String preheader, String content) {
        return """
                <!doctype html>
                <html lang="es">
                  <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width,initial-scale=1">
                    <meta name="color-scheme" content="light">
                    <meta name="supported-color-schemes" content="light">
                    <title>{{brand}}</title>
                  </head>
                  <body style="margin:0;padding:0;width:100%;background-color:{{page}};">
                    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:{{page}};font-size:1px;line-height:1px;">{{preheader}}</div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:{{page}};">
                      <tr>
                        <td align="center" style="padding:36px 16px 28px;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
                            <tr>
                              <td align="center" style="padding:0 0 20px;">{{header}}</td>
                            </tr>
                            <tr>
                              <td style="background-color:{{card}};border-radius:16px;border-top:4px solid {{primary}};">
                                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                  <tr>
                                    <td style="padding:36px 32px 32px;font-family:{{font}};font-size:16px;line-height:1.6;color:{{ink}};">
                                      {{content}}
                                    </td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                            <tr>
                              <td align="center" style="padding:22px 12px 0;font-family:{{font}};font-size:12px;line-height:1.6;color:{{muted}};">
                                <p style="margin:0 0 4px;">{{footer}}</p>
                                <p style="margin:0;">Correo automático, no hace falta responderlo.</p>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </body>
                </html>
                """
                .replace("{{brand}}", escapeHtml(brand.name()))
                .replace("{{page}}", PAGE)
                .replace("{{preheader}}", escapeHtml(preheader))
                .replace("{{header}}", header(brand))
                .replace("{{card}}", CARD)
                .replace("{{primary}}", brand.primary())
                .replace("{{font}}", FONT)
                .replace("{{ink}}", INK)
                .replace("{{content}}", content)
                .replace("{{muted}}", MUTED)
                .replace("{{footer}}", footer(brand));
    }

    /**
     * The opening line of the mail, with the name of the account already escaped.
     */
    public static String greeting(String name) {
        return "<p style=\"margin:0 0 16px;font-size:16px;\">Hola <strong>"
                + escapeHtml(name) + "</strong>:</p>";
    }

    /** A paragraph of the body. It receives HTML, so a caller can stress a word. */
    public static String paragraph(String html) {
        return "<p style=\"margin:0 0 24px;\">" + html + "</p>";
    }

    /**
     * The main action as a button. A table and a background color keep the shape in
     * Outlook, which ignores the border radius of the anchor.
     */
    public static String button(EmailBrand brand, String label, String href) {
        return """
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 26px;">
                  <tr>
                    <td align="center" bgcolor="{{primary}}" style="border-radius:10px;">
                      <a href="{{href}}" target="_blank" style="display:inline-block;padding:15px 32px;font-family:{{font}};font-size:16px;font-weight:bold;line-height:1;color:{{foreground}};text-decoration:none;border-radius:10px;">{{label}}</a>
                    </td>
                  </tr>
                </table>
                """
                .replace("{{primary}}", brand.primary())
                .replace("{{font}}", FONT)
                .replace("{{foreground}}", brand.primaryForeground())
                .replace("{{href}}", escapeHtml(href))
                .replace("{{label}}", escapeHtml(label));
    }

    /** The same link written out, so the account works even when the button fails. */
    public static String fallbackLink(EmailBrand brand, String href) {
        return """
                <p style="margin:0 0 8px;font-size:13px;color:{{muted}};">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
                <p style="margin:0 0 24px;font-size:13px;line-height:1.5;word-break:break-all;"><a href="{{href}}" target="_blank" style="color:{{primary}};">{{href}}</a></p>
                """
                .replace("{{muted}}", MUTED)
                .replace("{{primary}}", brand.primary())
                .replace("{{href}}", escapeHtml(href));
    }

    /** The closing note: how long the link lives, and what to do when it was unexpected. */
    public static String note(EmailBrand brand, String html) {
        return """
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:{{accent}};border-left:3px solid {{primary}};border-radius:0 8px 8px 0;">
                  <tr>
                    <td style="padding:12px 16px;font-family:{{font}};font-size:13px;line-height:1.5;color:{{foreground}};">{{note}}</td>
                  </tr>
                </table>
                """
                .replace("{{accent}}", brand.accent())
                .replace("{{primary}}", brand.primary())
                .replace("{{font}}", FONT)
                .replace("{{foreground}}", brand.accentForeground())
                .replace("{{note}}", html);
    }

    /**
     * The header: the logo of the brand. A platform brand adds its name, because its icon
     * carries none; a clinic logo is usually a wordmark and goes alone, and a clinic with
     * no logo shows its name instead.
     */
    private static String header(EmailBrand brand) {
        String name = "<span style=\"display:inline-block;vertical-align:middle;margin-left:12px;"
                + "font-family:" + FONT + ";font-size:24px;font-weight:bold;letter-spacing:-0.01em;"
                + "color:" + INK + ";\">" + escapeHtml(brand.name()) + "</span>";
        if (brand.logo() == null) {
            return "<span style=\"display:inline-block;font-family:" + FONT + ";font-size:24px;"
                    + "font-weight:bold;letter-spacing:-0.01em;color:" + INK + ";\">"
                    + escapeHtml(brand.name()) + "</span>";
        }
        String logo = "<img src=\"cid:" + EmailBrand.LOGO_CONTENT_ID + "\" height=\"52\" alt=\""
                + escapeHtml(brand.name()) + "\" style=\"display:inline-block;vertical-align:middle;"
                + "border:0;outline:none;text-decoration:none;height:52px;width:auto;max-width:240px;\">";
        return brand.platform() ? logo + name : logo;
    }

    private static String footer(EmailBrand brand) {
        return brand.platform()
                ? escapeHtml(brand.name()) + " · Agenda y citas para clínicas"
                : escapeHtml(brand.name()) + " · Enviado con AgendaPro";
    }

    /** HTML-safe text for a value typed by a user, ready to be embedded in a body. */
    public static String escape(String value) {
        return escapeHtml(value);
    }

    /** HTML-safe text: names are typed by an operator and must not inject markup. */
    private static String escapeHtml(String value) {
        return value
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
