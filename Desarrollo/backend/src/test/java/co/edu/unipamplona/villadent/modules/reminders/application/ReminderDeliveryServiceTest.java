package co.edu.unipamplona.villadent.modules.reminders.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.AttachManageTokenUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.GetReminderAppointmentUseCase;
import co.edu.unipamplona.villadent.modules.appointments.domain.ports.drivers.ReminderAppointment;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.Reminder;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderKind;
import co.edu.unipamplona.villadent.modules.reminders.domain.model.ReminderStatus;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ManageTokenGenerator;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ReminderRepository;
import co.edu.unipamplona.villadent.modules.reminders.domain.ports.drivens.ReminderSender;
import co.edu.unipamplona.villadent.support.BogotaReminderPolicy;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ReminderDeliveryServiceTest {

    private static final Clock CLOCK = Clock.fixed(
            Instant.parse("2026-10-26T14:00:00Z"), ZoneId.of("America/Bogota"));
    private static final LocalDate DAY = LocalDate.of(2026, 10, 26);

    @Mock
    private ReminderRepository reminders;

    @Mock
    private GetReminderAppointmentUseCase appointments;

    @Mock
    private AttachManageTokenUseCase attachManageToken;

    @Mock
    private ManageTokenGenerator tokenGenerator;

    @Mock
    private ReminderSender sender;

    private ReminderDeliveryService service;

    @BeforeEach
    void setUp() {
        service = new ReminderDeliveryService(
                reminders, appointments,
                new ManageLinkIssuer(attachManageToken, tokenGenerator, "http://localhost:4200/cita/"),
                sender, CLOCK, new BogotaReminderPolicy());
    }

    private Reminder programmed() {
        return new Reminder(9L, 7L, ReminderKind.RECORDATORIO, LocalDateTime.of(2026, 10, 26, 8, 0),
                null, ReminderStatus.PROGRAMADO, 0, null);
    }

    private ReminderAppointment view(boolean active, boolean future) {
        return new ReminderAppointment(
                7L, "VD-1001", "Ana María Rueda", "3001234567", "Dra. Laura Villamizar",
                "Limpieza", DAY, LocalTime.of(10, 0), active, future, null);
    }

    @Test
    void anUnknownReminderIsIgnored() {
        when(reminders.findById(9L)).thenReturn(Optional.empty());

        service.deliver(9L);

        verify(sender, never()).send(any());
    }

    @Test
    void anAlreadyHandledReminderIsIgnored() {
        when(reminders.findById(9L)).thenReturn(Optional.of(new Reminder(
                9L, 7L, ReminderKind.RECORDATORIO, LocalDateTime.of(2026, 10, 26, 8, 0), LocalDateTime.now(CLOCK),
                ReminderStatus.ENVIADO, 1, null)));

        service.deliver(9L);

        verify(sender, never()).send(any());
    }

    @Test
    void aCancelledAppointmentCancelsTheReminder() {
        when(reminders.findById(9L)).thenReturn(Optional.of(programmed()));
        when(appointments.find(7L)).thenReturn(Optional.of(view(false, true)));
        when(reminders.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        service.deliver(9L);

        ArgumentCaptor<Reminder> saved = ArgumentCaptor.forClass(Reminder.class);
        verify(reminders).save(saved.capture());
        assertThat(saved.getValue().status()).isEqualTo(ReminderStatus.CANCELADO);
    }

    @Test
    void aSuccessfulSendAttachesTheTokenAndMarksTheReminderSent() {
        when(reminders.findById(9L)).thenReturn(Optional.of(programmed()));
        when(appointments.find(7L)).thenReturn(Optional.of(view(true, true)));
        when(tokenGenerator.generate()).thenReturn("raw-token");
        when(tokenGenerator.hash("raw-token")).thenReturn("hashed-token");
        when(reminders.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        service.deliver(9L);

        verify(attachManageToken).attach(7L, "hashed-token");
        ArgumentCaptor<Reminder> saved = ArgumentCaptor.forClass(Reminder.class);
        verify(reminders).save(saved.capture());
        assertThat(saved.getValue().status()).isEqualTo(ReminderStatus.ENVIADO);
        verify(sender).send(org.mockito.ArgumentMatchers.argThat(
                message -> message.manageUrl().equals("http://localhost:4200/cita/raw-token")
                        // The WhatsApp button only carries the token whose hash was attached above.
                        && message.manageToken().equals("raw-token")));
    }

    @Test
    @DisplayName("CP-RF06-08: the confirmation also carries a working manage link")
    void aConfirmationIssuesItsOwnManageLink() {
        Reminder confirmation = new Reminder(
                9L, 7L, ReminderKind.CONFIRMACION, LocalDateTime.of(2026, 10, 26, 8, 0),
                null, ReminderStatus.PROGRAMADO, 0, null);
        when(reminders.findById(9L)).thenReturn(Optional.of(confirmation));
        when(appointments.find(7L)).thenReturn(Optional.of(view(true, true)));
        when(tokenGenerator.generate()).thenReturn("raw-confirmation-token");
        when(tokenGenerator.hash("raw-confirmation-token")).thenReturn("hashed-confirmation-token");
        when(reminders.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        service.deliver(9L);

        verify(attachManageToken).attachConfirmation(7L, "hashed-confirmation-token");
        verify(attachManageToken, never()).attach(any(), any());
        verify(sender).send(org.mockito.ArgumentMatchers.argThat(
                message -> message.kind() == ReminderKind.CONFIRMACION
                        && message.manageUrl().equals(
                                "http://localhost:4200/cita/raw-confirmation-token")
                        && message.manageToken().equals("raw-confirmation-token")));
    }

    @Test
    void aFailedSendEscapesSoTheCallerRecordsItOutsideTheTransaction() {
        when(reminders.findById(9L)).thenReturn(Optional.of(programmed()));
        when(appointments.find(7L)).thenReturn(Optional.of(view(true, true)));
        when(tokenGenerator.generate()).thenReturn("raw-token");
        when(tokenGenerator.hash("raw-token")).thenReturn("hashed-token");
        org.mockito.Mockito.doThrow(new IllegalStateException("No se pudo enviar"))
                .when(sender).send(any());

        assertThatThrownBy(() -> service.deliver(9L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("No se pudo enviar");
        verify(reminders, never()).save(any());
    }

    @Test
    void anAppointmentLookupFailureEscapes() {
        when(reminders.findById(9L)).thenReturn(Optional.of(programmed()));
        when(appointments.find(7L)).thenThrow(new IllegalStateException("No se pudo leer la cita"));

        assertThatThrownBy(() -> service.deliver(9L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("No se pudo leer la cita");
        verify(sender, never()).send(any());
    }

    @Test
    void aManageLinkFailureEscapesAfterTheTokenWasAttached() {
        when(reminders.findById(9L)).thenReturn(Optional.of(programmed()));
        when(appointments.find(7L)).thenReturn(Optional.of(view(true, true)));
        when(tokenGenerator.generate()).thenReturn("raw-token");
        when(tokenGenerator.hash("raw-token")).thenReturn("hashed-token");
        org.mockito.Mockito.doThrow(new IllegalStateException("No se pudo guardar el enlace"))
                .when(attachManageToken).attach(7L, "hashed-token");

        assertThatThrownBy(() -> service.deliver(9L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("No se pudo guardar el enlace");
        verify(reminders, never()).save(any());
    }
}
