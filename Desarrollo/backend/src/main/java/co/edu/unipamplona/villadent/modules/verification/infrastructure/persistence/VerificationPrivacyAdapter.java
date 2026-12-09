package co.edu.unipamplona.villadent.modules.verification.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.patients.domain.ports.drivens.VerificationPrivacyPort;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import org.springframework.stereotype.Repository;

@Repository
public class VerificationPrivacyAdapter implements VerificationPrivacyPort {

    private final VerificationCodeJpaRepository codes;
    private final VerificationTokenJpaRepository tokens;

    public VerificationPrivacyAdapter(VerificationCodeJpaRepository codes, VerificationTokenJpaRepository tokens) {
        this.codes = codes;
        this.tokens = tokens;
    }

    @Override
    public void anonymizePhone(String phone) {
        Long clinicId = TenantContext.requireClinicId();
        codes.anonymizePhone(clinicId, phone);
        tokens.anonymizePhone(clinicId, phone);
    }
}
