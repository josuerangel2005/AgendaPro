package co.edu.unipamplona.villadent.modules.procedures.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import co.edu.unipamplona.villadent.modules.procedures.domain.error.InvalidProcedureDataException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ProcedureTest {

    @Test
    @DisplayName("accepts any whole duration between 5 and 480 minutes")
    void acceptsAnyDurationInsideTheRange() {
        for (int duration : new int[] {5, 20, 30, 45, 60, 90, 480}) {
            assertThat(Procedure.create("Procedimiento", duration, 120_000).durationMinutes())
                    .isEqualTo(duration);
        }
    }

    @Test
    @DisplayName("CP-RF12-02: a duration outside 5 to 480 minutes is rejected")
    void rejectsADurationOutsideTheRange() {
        for (int duration : new int[] {0, 4, 481}) {
            assertThatThrownBy(() -> Procedure.create("Procedimiento", duration, 120_000))
                    .isInstanceOf(InvalidProcedureDataException.class)
                    .hasMessage("La duración del procedimiento debe estar entre 5 y 480 minutos.");
        }
    }

    @Test
    @DisplayName("CP-RF12-02: a 20-minute procedure is accepted, the prototype menu is gone")
    void acceptsTwentyMinutes() {
        assertThat(Procedure.create("Revisión", 20, 120_000).durationMinutes()).isEqualTo(20);
    }

    @Test
    @DisplayName("rejects a blank name")
    void rejectsABlankName() {
        assertThatThrownBy(() -> Procedure.create(" ", 30, 120_000))
                .isInstanceOf(InvalidProcedureDataException.class);
    }

    @Test
    @DisplayName("CP-RF12-09: the price is a whole amount in COP and cannot be negative")
    void rejectsANegativePrice() {
        assertThatThrownBy(() -> Procedure.create("Procedimiento", 30, -1))
                .isInstanceOf(InvalidProcedureDataException.class)
                .hasMessage("El precio del procedimiento debe ser un número entero mayor o igual a 0.");
    }

    @Test
    @DisplayName("CP-RF12-09: a zero price is accepted and the details can be changed")
    void acceptsZeroPriceAndChangesDetails() {
        Procedure procedure = Procedure.create("Procedimiento", 30, 0);

        Procedure updated = procedure.changeDetails("Limpieza", 45, 80_000);

        assertThat(updated.name()).isEqualTo("Limpieza");
        assertThat(updated.durationMinutes()).isEqualTo(45);
        assertThat(updated.priceCop()).isEqualTo(80_000);
        assertThat(updated.isActive()).isTrue();
    }
}
