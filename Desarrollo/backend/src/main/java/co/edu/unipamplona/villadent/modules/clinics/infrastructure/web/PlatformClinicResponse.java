package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

/**
 * One clinic as the platform panel sees it.
 *
 * <p>{@code invitationDelivered} only carries information on the creation answer (S5): it is
 * {@code false} when the clinic and its pending first auxiliary were created but their
 * confirmation link could not be issued or delivered, so the panel must resend it with
 * {@code POST /api/v1/platform/clinics/{id}/assistant/verification}. It is {@code true} when
 * the link left or when the account needed no invitation at all. The other platform routes
 * issue no invitation, so they report {@code true}: nothing is pending because of them.
 */
public record PlatformClinicResponse(
        Long id,
        String slug,
        String name,
        String shortName,
        String timeZone,
        String countryCode,
        boolean active,
        String customDomain,
        boolean invitationDelivered,
        String deletedAt,
        String plan,
        String planExpiresOn) {
}
