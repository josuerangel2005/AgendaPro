import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuditEntryDto, AuditPageDto } from '../../../core/api/api.types';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { CLOCK } from '../../../core/services/tokens';
import { clickButton, getByText, settle, text } from '../../../shared/testing/dom';
import { createFakeStore, FakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ToastService } from '../../../shared/ui/toast';
import { AuditLogPage } from './audit-log-page';

const NOW = new Date(2026, 9, 14, 9, 10);

const CLINIC = {
  clinic: () => ({ slug: 'villadent', timeZone: 'America/Bogota' }),
  slug: () => 'villadent',
};

function makeEntry(overrides: Partial<AuditEntryDto> = {}): AuditEntryDto {
  return {
    id: 1,
    occurredAt: '2026-10-14T14:05:00Z',
    actorType: 'STAFF',
    userId: 2,
    userName: 'Ana María Rueda',
    roles: ['Administrador'],
    action: 'APPOINTMENT_CANCELLED',
    targetType: 'Cita',
    targetId: '42',
    ip: '127.0.0.1',
    ...overrides,
  };
}

function makePage(overrides: Partial<AuditPageDto> = {}): AuditPageDto {
  return { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, ...overrides };
}

describe('AuditLogPage', () => {
  let fixture: ComponentFixture<AuditLogPage>;
  let el: HTMLElement;
  let store: FakeStore;

  beforeEach(async () => {
    store = createFakeStore({ now: NOW });
    store.audit.mockResolvedValue(
      makePage({
        items: [
          makeEntry(),
          makeEntry({
            id: 2,
            occurredAt: '2026-10-14T15:00:00Z',
            actorType: 'PACIENTE',
            userId: null,
            userName: null,
            roles: [],
            action: 'MANAGE_LINK_OPENED',
            targetType: 'Cita',
            targetId: '42',
          }),
          makeEntry({
            id: 3,
            actorType: 'SISTEMA',
            userId: null,
            userName: null,
            roles: [],
            action: 'REMINDER_SENT',
            targetType: 'Recordatorio',
            targetId: null,
          }),
        ],
        totalElements: 3,
        totalPages: 1,
      }),
    );
    store.auditActions.mockResolvedValue([
      { code: 'APPOINTMENT_CANCELLED', label: 'Cita cancelada' },
      { code: 'MANAGE_LINK_OPENED', label: 'Enlace de gestión abierto' },
      { code: 'REMINDER_SENT', label: 'Recordatorio enviado' },
    ]);
    store.auditUsers.mockResolvedValue([{ id: 2, name: 'Ana María Rueda' }]);
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:audit'), revokeObjectURL: vi.fn() });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CLOCK, useValue: () => new Date(NOW) },
        provideFakeStore(store),
        { provide: ClinicConfigService, useValue: CLINIC as unknown as ClinicConfigService },
      ],
    });
    fixture = TestBed.createComponent(AuditLogPage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => vi.unstubAllGlobals());

  async function refresh(): Promise<void> {
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  function lastQuery(): unknown {
    return store.audit.mock.calls.at(-1)?.[0];
  }

  function setValue(id: string, value: string, eventName = 'change'): void {
    const control = el.querySelector(id) as HTMLInputElement | HTMLSelectElement;
    control.value = value;
    control.dispatchEvent(new Event(eventName));
  }

  function exportButton(): HTMLButtonElement {
    return Array.from(el.querySelectorAll('button')).find((button) =>
      (button.textContent ?? '').includes('Exportar CSV'),
    ) as HTMLButtonElement;
  }

  it('CP-RF17-04: renders the rows with staff, patient and system labels', async () => {
    await refresh();
    const body = text(el.querySelector('table') as Element);
    expect(body).toContain('14/10/2026 09:05');
    expect(body).toContain('Ana María Rueda');
    expect(body).toContain('Paciente (enlace de gestión)');
    expect(body).toContain('Sistema');
    expect(body).toContain('Cita cancelada');
    expect(body).toContain('Recordatorio enviado');
    expect(body).toContain('Cita · 42');
    expect(store.auditUsers).toHaveBeenCalledTimes(1);
    expect(store.auditActions).toHaveBeenCalledTimes(1);
  });

  it('CP-RF17-04: sends the selected filters and the 0-based page', async () => {
    expect(lastQuery()).toEqual({ from: '2026-09-15', to: '2026-10-14', page: 0, size: 20 });

    setValue('#aud-desde', '2026-10-01', 'input');
    await refresh();
    setValue('#aud-usuario', '2');
    await refresh();
    setValue('#aud-accion', 'APPOINTMENT_CANCELLED');
    await refresh();

    expect(lastQuery()).toEqual({
      from: '2026-10-01',
      to: '2026-10-14',
      userId: '2',
      action: 'APPOINTMENT_CANCELLED',
      page: 0,
      size: 20,
    });
    expect((el.querySelector('#aud-usuario') as HTMLSelectElement).value).toBe('2');
  });

  it('CP-RF17-04: paginates with a 1-based control and a 0-based request', async () => {
    store.audit.mockResolvedValue(makePage({ items: [makeEntry()], totalElements: 45, totalPages: 3 }));
    setValue('#aud-desde', '2026-10-01', 'input');
    await refresh();

    clickButton(el, 'Siguiente');
    await refresh();

    expect(lastQuery()).toMatchObject({ page: 1, size: 20 });
    expect(text(el)).toContain('Página 2 de 3');
  });

  it('CP-RF17-04: shows the empty state and disables the CSV export', async () => {
    store.audit.mockResolvedValue(makePage());
    setValue('#aud-desde', '2026-10-02', 'input');
    await refresh();

    expect(getByText(el, 'p', 'No hay registros para estos filtros.').textContent).toContain(
      'No hay registros para estos filtros.',
    );
    expect(exportButton().disabled).toBe(true);
  });

  it('CP-RF17-04: exports the CSV with the same filters as the table', async () => {
    store.exportAuditCsv.mockResolvedValue({
      blob: new Blob(['id,fecha']),
      filename: 'auditoria-villadent-2026-09-15-2026-10-14.csv',
    });

    exportButton().click();
    await refresh();

    expect(store.exportAuditCsv).toHaveBeenCalledWith({
      from: '2026-09-15',
      to: '2026-10-14',
    });
    expect(TestBed.inject(ToastService).message()).toContain('Auditoría exportada');
    expect(URL.createObjectURL).toHaveBeenCalled();
  });
});
