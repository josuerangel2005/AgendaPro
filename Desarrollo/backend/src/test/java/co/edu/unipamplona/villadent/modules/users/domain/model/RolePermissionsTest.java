package co.edu.unipamplona.villadent.modules.users.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.EnumSet;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class RolePermissionsTest {

    @Test
    @DisplayName("CP-RF09-01: the owner keeps every reception power plus reports and deactivation")
    void theAdminKeepsTheUnionOfItsRoles() {
        assertThat(RolePermissions.permissionsFor(Role.ADMIN))
                .containsAll(RolePermissions.permissionsFor(Role.AUXILIAR))
                .contains(Permission.REPORTES_VER, Permission.PERSONAL_DESACTIVAR);
    }

    @Test
    @DisplayName("CP-RF09-01: the dentist only sees their own agenda and edits their profile")
    void theDentistHasTheReadOnlyOwnAgenda() {
        assertThat(RolePermissions.permissionsFor(Role.ODONTOLOGO))
                .containsExactlyInAnyOrder(Permission.AGENDA_VER_PROPIAS, Permission.PERFIL_EDITAR);
    }

    @Test
    @DisplayName("A user with several roles gets the union without duplicates")
    void multipleRolesAreUnioned() {
        var permissions = RolePermissions.permissionsFor(
                EnumSet.of(Role.AUXILIAR, Role.ODONTOLOGO));

        assertThat(permissions)
                .contains(Permission.AGENDA_VER_PROPIAS, Permission.AGENDA_VER_TODAS)
                .contains(Permission.CITAS_GESTIONAR, Permission.PERFIL_EDITAR);
        assertThat(permissions).hasSize(8);
    }
}
