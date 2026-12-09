package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditAction;
import co.edu.unipamplona.villadent.modules.audit.domain.model.AuditTargetType;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryCommand;
import co.edu.unipamplona.villadent.modules.audit.domain.ports.drivers.RecordAuditEntryUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.InvalidClinicSettingsException;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicPlan;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ChangeClinicPlanUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PlatformClinicSummary;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformClinicRepository;
import java.time.LocalDate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Changes the plan of a clinic on the platform pool and records the change in the
 * platform audit log (RF17). The platform panel calls it after an off-platform payment.
 */
public class ChangeClinicPlanService implements ChangeClinicPlanUseCase {

    private final PlatformClinicRepository clinics;
    private final RecordAuditEntryUseCase audit;

    public ChangeClinicPlanService(
            PlatformClinicRepository clinics,
            RecordAuditEntryUseCase audit) {
        this.clinics = clinics;
        this.audit = audit;
    }

    @Override
    @Transactional("platformTransactionManager")
    public PlatformClinicSummary change(long clinicId, ChangeClinicPlanCommand command) {
        if (command == null || command.plan() == null) {
            throw new InvalidClinicSettingsException("El plan es obligatorio.");
        }
        clinics.findById(clinicId).orElseThrow(ClinicNotFoundException::new);
        LocalDate expiresOn = command.plan() == ClinicPlan.PRO ? command.expiresOn() : null;
        clinics.setPlan(clinicId, command.plan(), expiresOn);
        Clinic updated = clinics.findById(clinicId).orElseThrow(ClinicNotFoundException::new);
        audit.record(RecordAuditEntryCommand.platform(
                AuditAction.CAMBIAR_PLAN,
                AuditTargetType.CLINICA,
                String.valueOf(clinicId),
                clinicId,
                updated.slug().value()));
        return PlatformClinicSummaries.of(
                updated, clinics.findVerifiedDomain(clinicId).orElse(null));
    }
}
