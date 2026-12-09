package co.edu.unipamplona.villadent.modules.users.domain.model;

import java.util.Arrays;
import java.util.Optional;

/**
 * Atomic capabilities checked by the backend and mirrored by the frontend.
 *
 * <p>The database stores roles, never permissions: the mapping lives here so a change of
 * the policy is a code change, not a data migration. The JWT carries the resolved union so
 * the frontend can hide what it cannot use.
 */
public enum Permission {
    AGENDA_VER_PROPIAS("agenda:ver_propia"),
    AGENDA_VER_TODAS("agenda:ver_todas"),
    CITAS_GESTIONAR("citas:gestionar"),
    PACIENTES_GESTIONAR("pacientes:gestionar"),
    PACIENTES_EXPORTAR("pacientes:exportar"),
    SERVICIOS_GESTIONAR("servicios:gestionar"),
    CLINICA_CONFIGURAR("clinica:configurar"),
    PERSONAL_CREAR("personal:crear"),
    PERSONAL_DESACTIVAR("personal:desactivar"),
    PERFIL_EDITAR("perfil:editar"),
    REPORTES_VER("reportes:ver"),
    AUDITORIA_VER("auditoria:ver");

    private final String code;

    Permission(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static Optional<Permission> fromCode(String code) {
        return Arrays.stream(values())
                .filter(permission -> permission.code.equals(code))
                .findFirst();
    }
}
