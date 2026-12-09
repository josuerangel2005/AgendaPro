package co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import java.util.Set;

public interface ProvisionClinicUseCase {

    ProvisionClinicResult provision(ProvisionClinicCommand command);

    /**
     * The clinic that was created plus whether its invitation actually left.
     *
     * <p>{@code invitationDelivered == false} means «creada, invitación pendiente de
     * reenvío»: the clinic and its pending auxiliary committed, the link did not leave, so
     * the panel can resend it with {@link #clinic() clinic.id()} alone
     * ({@code POST /api/v1/platform/clinics/{id}/assistant/verification}) instead of
     * retrying a creation that would now hit the taken-slug check. It is true when the link
     * left or when no link was needed at all, because then nothing is pending.
     */
    record ProvisionClinicResult(PlatformClinicSummary clinic, boolean invitationDelivered) {
    }

    /**
     * One creation of a clinic with its first account.
     *
     * <p>{@code firstRoles} is the role set of that first account and
     * {@code assistantInvitation} says whether the first-assistant invitation link must be
     * sent when the account is born pending. The platform panel keeps the historical
     * combination (reception plus administration, invitation always due); the public
     * signup asks for an administrator only and confirms the address with its own link.
     */
    record ProvisionClinicCommand(
            String slug,
            String name,
            String shortName,
            String appointmentPrefix,
            String assistantName,
            String assistantEmail,
            String assistantPassword,
            Long createdBy,
            Set<Role> firstRoles,
            boolean assistantInvitation,
            boolean pending,
            ClinicPlan plan) {

        /**
         * The historical eleven fields, with the platform default plan: a clinic created
         * from the platform panel stays on Pro without expiry (RF19, S2).
         */
        public ProvisionClinicCommand(
                String slug,
                String name,
                String shortName,
                String appointmentPrefix,
                String assistantName,
                String assistantEmail,
                String assistantPassword,
                Long createdBy,
                Set<Role> firstRoles,
                boolean assistantInvitation,
                boolean pending) {
            this(slug, name, shortName, appointmentPrefix, assistantName, assistantEmail,
                    assistantPassword, createdBy, firstRoles, assistantInvitation, pending,
                    ClinicPlan.PRO);
        }

        /** The platform panel form: reception plus administration, invitation always due. */
        public ProvisionClinicCommand(
                String slug,
                String name,
                String shortName,
                String appointmentPrefix,
                String assistantName,
                String assistantEmail,
                String assistantPassword,
                Long createdBy) {
            this(slug, name, shortName, appointmentPrefix, assistantName, assistantEmail,
                    assistantPassword, createdBy, Set.of(Role.AUXILIAR, Role.ADMIN), true, false,
                    ClinicPlan.PRO);
        }
    }
}
