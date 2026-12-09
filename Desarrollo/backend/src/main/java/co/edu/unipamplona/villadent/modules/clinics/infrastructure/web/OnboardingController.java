package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetOnboardingChecklistUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetOnboardingChecklistUseCase.OnboardingItem;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** «Primeros pasos» of the staff home: only an administrator may read it. */
@RestController
@RequestMapping("/api/v1/onboarding")
public class OnboardingController {

    private final GetOnboardingChecklistUseCase getOnboardingChecklistUseCase;

    public OnboardingController(GetOnboardingChecklistUseCase getOnboardingChecklistUseCase) {
        this.getOnboardingChecklistUseCase = getOnboardingChecklistUseCase;
    }

    @GetMapping("/checklist")
    public List<OnboardingItem> checklist() {
        return getOnboardingChecklistUseCase.checklist(TenantContext.requireClinicId());
    }
}
