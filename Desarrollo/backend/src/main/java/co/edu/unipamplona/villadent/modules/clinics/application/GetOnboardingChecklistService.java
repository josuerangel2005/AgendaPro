package co.edu.unipamplona.villadent.modules.clinics.application;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetOnboardingChecklistUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.OnboardingChecklistRepository;
import java.util.List;

/**
 * Builds «Primeros pasos» from the data the clinic already has: an item is done when the
 * clinic already stored that data, so nothing has to be marked by hand.
 */
public class GetOnboardingChecklistService implements GetOnboardingChecklistUseCase {

    private final OnboardingChecklistRepository checklist;

    public GetOnboardingChecklistService(OnboardingChecklistRepository checklist) {
        this.checklist = checklist;
    }

    @Override
    public List<OnboardingItem> checklist(long clinicId) {
        return List.of(
                new OnboardingItem(
                        "schedule", "Configura el horario de atención",
                        checklist.scheduleCustomized(clinicId), "/panel/configuracion"),
                new OnboardingItem(
                        "procedures", "Agrega tus procedimientos",
                        checklist.hasProcedures(clinicId), "/panel/procedimientos"),
                new OnboardingItem(
                        "dentists", "Agrega a tus odontólogos",
                        checklist.hasDentists(clinicId), "/panel/personal"),
                new OnboardingItem(
                        "whatsapp", "Conecta tu WhatsApp",
                        checklist.hasWhatsapp(clinicId), "/panel/configuracion"));
    }
}
