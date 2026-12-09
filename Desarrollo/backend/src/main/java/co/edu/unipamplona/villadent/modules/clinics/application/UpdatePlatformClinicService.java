package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicSettingsException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PlatformClinicSummary;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdatePlatformClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.shared.error.ConflictException;
import java.util.List;
import java.util.Locale;
import org.springframework.transaction.annotation.Transactional;

public class UpdatePlatformClinicService implements UpdatePlatformClinicUseCase {

    private static final String DOMAIN = "^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$";
    private static final String IPV4 = "^\\d{1,3}(\\.\\d{1,3}){3}$";

    private final PlatformClinicRepository clinics;
    private final String platformDomain;
    private final String platformAdminDomain;
    private final List<String> reservedHosts;
    private final RecordAuditEntryUseCase audit;

    public UpdatePlatformClinicService(
            PlatformClinicRepository clinics,
            String platformDomain,
            String platformAdminDomain,
            List<String> reservedHosts,
            RecordAuditEntryUseCase audit) {
        this.clinics = clinics;
        this.platformDomain = normalizeConfiguredHost(platformDomain);
        this.platformAdminDomain = normalizeConfiguredHost(platformAdminDomain);
        this.reservedHosts = reservedHosts == null ? List.of() : List.copyOf(reservedHosts);
        this.audit = audit;
    }

    @Override
    @Transactional("platformTransactionManager")
    public PlatformClinicSummary update(long clinicId, UpdatePlatformClinicCommand command) {
        boolean hasActive = command != null && command.active() != null;
        boolean hasDomain = command != null
                && command.customDomain() != null
                && !command.customDomain().isBlank();
        if (hasActive == hasDomain) {
            throw new InvalidClinicSettingsException(
                    "Envía solo el estado activo o el dominio personalizado.");
        }
        clinics.findById(clinicId)
                .orElseThrow(ClinicNotFoundException::new);
        String domain;
        if (hasActive) {
            clinics.setActive(clinicId, command.active());
            domain = clinics.findVerifiedDomain(clinicId).orElse(null);
        } else {
            domain = normalizeDomain(command.customDomain());
            Long owner = clinics.findDomainOwner(domain).orElse(null);
            if (owner != null && owner != clinicId) {
                throw new ConflictException(
                        "CLINIC_DOMAIN_TAKEN", "Ese dominio ya está registrado por otra clínica.");
            }
            clinics.setCustomDomain(clinicId, domain);
        }
        Clinic updated = clinics.findById(clinicId)
                .orElseThrow(ClinicNotFoundException::new);
        if (hasActive) {
            audit.record(RecordAuditEntryCommand.platform(
                    command.active() ? AuditAction.REACTIVAR_CLINICA : AuditAction.SUSPENDER_CLINICA,
                    AuditTargetType.CLINICA,
                    String.valueOf(clinicId),
                    clinicId,
                    updated.slug().value()));
        }
        return PlatformClinicSummaries.of(updated, domain);
    }

    private String normalizeDomain(String customDomain) {
        String domain = customDomain.trim().toLowerCase(Locale.ROOT);
        while (domain.endsWith(".")) {
            domain = domain.substring(0, domain.length() - 1);
        }
        if (domain.length() > 253
                || !domain.matches(DOMAIN)
                || domain.matches(IPV4)
                || isReserved(domain)) {
            throw new InvalidClinicSettingsException("El dominio personalizado no es válido.");
        }
        return domain;
    }

    private boolean isReserved(String domain) {
        if ("localhost".equals(domain)
                || domain.equals(platformDomain)
                || domain.equals(platformAdminDomain)
                || isSubdomainOf(domain, platformDomain)) {
            return true;
        }
        return reservedHosts.stream().anyMatch(host -> domain.equals(host) || isSubdomainOf(domain, host));
    }

    private boolean isSubdomainOf(String domain, String parent) {
        return parent != null && domain.endsWith("." + parent);
    }

    private String normalizeConfiguredHost(String host) {
        if (host == null) {
            return null;
        }
        String normalized = host.trim().toLowerCase(Locale.ROOT);
        int portSeparator = normalized.indexOf(':');
        if (portSeparator >= 0) {
            normalized = normalized.substring(0, portSeparator);
        }
        return normalized.isEmpty() ? null : normalized;
    }
}
