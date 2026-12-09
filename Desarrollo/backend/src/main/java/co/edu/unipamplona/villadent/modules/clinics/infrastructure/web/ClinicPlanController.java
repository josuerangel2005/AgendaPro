package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicPlanUseCase;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The plan of the clinic of the signed-in administrator (RF19, S6). */
@RestController
@RequestMapping("/api/v1/plan")
public class ClinicPlanController {

    private final GetClinicPlanUseCase getPlan;

    public ClinicPlanController(GetClinicPlanUseCase getPlan) {
        this.getPlan = getPlan;
    }

    @GetMapping
    public ClinicPlanResponse plan() {
        return ClinicPlanResponse.from(getPlan.plan());
    }
}
