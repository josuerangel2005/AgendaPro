package co.edu.unipamplona.villadent.modules.audit.domain.model;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/** Acciones auditables; el código es el valor estable que se guarda en la base de datos. */
public enum AuditAction {
    VER_PACIENTE("ver_paciente", "Ver paciente", AuditScope.CLINICA),
    EXPORTAR_DATOS_PACIENTE("exportar_datos_paciente", "Exportar datos del paciente", AuditScope.CLINICA),
    ELIMINAR_DATOS_PACIENTE("eliminar_datos_paciente", "Eliminar datos del paciente", AuditScope.CLINICA),
    CREAR_CITA("crear_cita", "Crear cita", AuditScope.CLINICA),
    REPROGRAMAR_CITA("reprogramar_cita", "Reprogramar cita", AuditScope.CLINICA),
    CONFIRMAR_CITA("confirmar_cita", "Confirmar cita", AuditScope.CLINICA),
    CANCELAR_CITA("cancelar_cita", "Cancelar cita", AuditScope.CLINICA),
    CAMBIAR_ESTADO_CITA("cambiar_estado_cita", "Cambiar estado de cita", AuditScope.CLINICA),
    PUBLICAR_SITIO("publicar_sitio", "Publicar sitio", AuditScope.CLINICA),
    SUSPENDER_CLINICA("suspender_clinica", "Suspender clínica", AuditScope.PLATAFORMA),
    REACTIVAR_CLINICA("reactivar_clinica", "Reactivar clínica", AuditScope.PLATAFORMA),
    EXPORTAR_CLINICA("exportar_clinica", "Exportar clínica", AuditScope.PLATAFORMA),
    ELIMINAR_CLINICA("eliminar_clinica", "Eliminar clínica", AuditScope.PLATAFORMA),
    CAMBIAR_PLAN("cambiar_plan", "Cambiar plan", AuditScope.PLATAFORMA);

    private final String code;
    private final String label;
    private final AuditScope scope;

    AuditAction(String code, String label, AuditScope scope) {
        this.code = code;
        this.label = label;
        this.scope = scope;
    }

    public String code() {
        return code;
    }

    public String label() {
        return label;
    }

    public AuditScope scope() {
        return scope;
    }

    public static List<AuditAction> clinicActions() {
        return Arrays.stream(values())
                .filter(action -> action.scope == AuditScope.CLINICA)
                .toList();
    }

    public static Optional<AuditAction> fromCode(String code) {
        return Arrays.stream(values())
                .filter(action -> action.code.equals(code))
                .findFirst();
    }
}
