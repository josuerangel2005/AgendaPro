package co.edu.unipamplona.villadent.modules.users.domain.model;

import java.util.Collection;
import java.util.Collections;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * Role-to-permission policy. A user's permissions are the union over all of its roles,
 * so a professional who is also the owner keeps both sets at the same time.
 */
public final class RolePermissions {

    private static final Set<Permission> AUXILIAR_PERMISSIONS = Collections.unmodifiableSet(EnumSet.of(
            Permission.AGENDA_VER_TODAS,
            Permission.CITAS_GESTIONAR,
            Permission.PACIENTES_GESTIONAR,
            Permission.SERVICIOS_GESTIONAR,
            Permission.CLINICA_CONFIGURAR,
            Permission.PERSONAL_CREAR,
            Permission.PERFIL_EDITAR));

    private static final Set<Permission> ADMIN_PERMISSIONS;

    static {
        EnumSet<Permission> admin = EnumSet.copyOf(AUXILIAR_PERMISSIONS);
        admin.add(Permission.PERSONAL_DESACTIVAR);
        admin.add(Permission.REPORTES_VER);
        admin.add(Permission.AUDITORIA_VER);
        admin.add(Permission.PACIENTES_EXPORTAR);
        ADMIN_PERMISSIONS = Collections.unmodifiableSet(admin);
    }

    private static final Map<Role, Set<Permission>> BY_ROLE = Map.of(
            Role.AUXILIAR, AUXILIAR_PERMISSIONS,
            Role.ODONTOLOGO, Collections.unmodifiableSet(EnumSet.of(
                    Permission.AGENDA_VER_PROPIAS,
                    Permission.PERFIL_EDITAR)),
            Role.ADMIN, ADMIN_PERMISSIONS,
            Role.PLATAFORMA, Collections.unmodifiableSet(EnumSet.noneOf(Permission.class)));

    private RolePermissions() {
    }

    public static Set<Permission> permissionsFor(Role role) {
        return BY_ROLE.getOrDefault(role, Set.of());
    }

    public static Set<Permission> permissionsFor(Collection<Role> roles) {
        EnumSet<Permission> result = EnumSet.noneOf(Permission.class);
        if (roles == null) {
            return result;
        }
        for (Role role : roles) {
            result.addAll(permissionsFor(role));
        }
        return Collections.unmodifiableSet(result);
    }
}
