import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminProcedureDto } from '../../../core/api/clinic-api';
import { AppStore } from '../../../core/services/app-store.service';
import { ASSISTANT_SESSION } from '../../../shared/testing/session';
import { DENTISTS, createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { settle, text, typeInto } from '../../../shared/testing/dom';
import { ProceduresAdminApi } from '../data/procedures-admin-api';
import { AdminProceduresPage } from './admin-procedures-page';

interface Calls {
  create: unknown[];
  update: unknown[];
  updateDentists: unknown[];
  setActive: unknown[];
}

function fakeApi(): { api: unknown; calls: Calls; procedures: ReturnType<typeof signal<readonly AdminProcedureDto[]>> } {
  const procedures = signal<readonly AdminProcedureDto[]>([]);
  const calls: Calls = { create: [], update: [], updateDentists: [], setActive: [] };

  const api = {
    procedures: procedures.asReadonly(),
    loading: signal(false).asReadonly(),
    saving: signal(false).asReadonly(),
    error: signal<string | null>(null).asReadonly(),
    load: () => Promise.resolve(),
    create: (payload: unknown) => {
      calls.create.push(payload);
      return Promise.resolve(true);
    },
    update: (id: number, payload: unknown) => {
      calls.update.push({ id, ...(payload as object) });
      return Promise.resolve(true);
    },
    updateDentists: (id: number, dentistIds: readonly number[]) => {
      calls.updateDentists.push({ id, dentistIds });
      return Promise.resolve(true);
    },
    setActive: (id: number, active: boolean) => {
      calls.setActive.push({ id, active });
      return Promise.resolve(true);
    },
  };

  return { api, calls, procedures };
}

function submit(root: HTMLElement): void {
  root
    .querySelector('form')
    ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function typeIntoName(root: HTMLElement, value: string): void {
  const input = root.querySelector<HTMLInputElement>('#procedimiento-nombre');
  if (!input) throw new Error('Name input not found');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function typeIntoDuration(root: HTMLElement, value: string): void {
  const input = root.querySelector<HTMLInputElement>('#procedimiento-duracion');
  if (!input) throw new Error('Duration input not found');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function typeIntoPrice(root: HTMLElement, value: string): void {
  const input = root.querySelector<HTMLInputElement>('#procedimiento-precio');
  if (!input) throw new Error('Price input not found');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function dentistField(root: HTMLElement): HTMLButtonElement {
  return root.querySelector<HTMLButtonElement>('#procedimiento-odontologos') as HTMLButtonElement;
}

function dentistOptions(root: HTMLElement): HTMLButtonElement[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('[role="listbox"] [role="option"]'));
}

describe('AdminProceduresPage', () => {
  let fixture: ComponentFixture<AdminProceduresPage>;
  let harness: ReturnType<typeof fakeApi>;

  beforeEach(() => {
    harness = fakeApi();
    TestBed.configureTestingModule({
      providers: [
        provideFakeStore(createFakeStore({ session: ASSISTANT_SESSION })),
        { provide: ProceduresAdminApi, useValue: harness.api },
      ],
    });
  });

  async function render(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(AdminProceduresPage);
    fixture.detectChanges();
    await settle();
    fixture.componentInstance.openCreate();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  async function renderList(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(AdminProceduresPage);
    fixture.detectChanges();
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  /** Opens the dentist field and marks the doctor at that position of the list. */
  function toggleDentist(root: HTMLElement, index = 0): void {
    if (!root.querySelector('#procedimiento-odontologos-list')) {
      dentistField(root).click();
      fixture.detectChanges();
    }
    const option = dentistOptions(root)[index];
    if (!option) throw new Error('Dentist option not found');
    option.click();
  }

  it('CP-RF12-08: blocks saving a procedure without a name, a price or a dentist', async () => {
    const root = await render();

    submit(root);
    fixture.detectChanges();

    expect(text(root)).toContain('El nombre del procedimiento es obligatorio.');
    expect(text(root)).toContain('Escribe el precio del procedimiento.');
    expect(text(root)).toContain('Seleccione al menos un odontólogo.');
    expect(harness.calls.create).toHaveLength(0);

    typeIntoName(root, 'Blanqueamiento');
    fixture.detectChanges();
    submit(root);
    fixture.detectChanges();

    expect(text(root)).not.toContain('El nombre del procedimiento es obligatorio.');
    expect(text(root)).toContain('Seleccione al menos un odontólogo.');
    expect(harness.calls.create).toHaveLength(0);
  });

  it('CP-RF12-08: saves the procedure once a name, a price and a dentist are chosen', async () => {
    const root = await render();

    typeIntoName(root, 'Blanqueamiento');
    typeIntoDuration(root, '30');
    typeIntoPrice(root, '45000');
    toggleDentist(root);
    fixture.detectChanges();
    submit(root);
    await settle();
    fixture.detectChanges();

    expect(harness.calls.create).toHaveLength(1);
    expect(harness.calls.create[0]).toMatchObject({
      name: 'Blanqueamiento',
      durationMinutes: 30,
      priceCop: 45000,
    });
  });

  // The dentists are a multi-select input list: the field opens a panel where whole rows
  // are marked with a check, and a procedure can be performed by several doctors.
  it('CP-RF12-01: the dentist list marks several doctors at once', async () => {
    const root = await render();

    // Closed by default: the field is what opens the list.
    expect(dentistOptions(root)).toHaveLength(0);
    dentistField(root).click();
    fixture.detectChanges();

    const listbox = root.querySelector('#procedimiento-odontologos-list');
    expect(listbox?.getAttribute('aria-multiselectable')).toBe('true');
    expect(dentistOptions(root)).toHaveLength(3);

    typeIntoName(root, 'Blanqueamiento');
    typeIntoDuration(root, '30');
    typeIntoPrice(root, '45000');
    toggleDentist(root, 0);
    fixture.detectChanges();
    toggleDentist(root, 1);
    fixture.detectChanges();

    expect(dentistOptions(root)[0].getAttribute('aria-selected')).toBe('true');
    expect(dentistOptions(root)[1].getAttribute('aria-selected')).toBe('true');
    expect(dentistOptions(root)[2].getAttribute('aria-selected')).toBe('false');

    submit(root);
    await settle();
    fixture.detectChanges();

    expect(harness.calls.create).toHaveLength(1);
    const payload = harness.calls.create[0] as { dentistIds: number[] };
    expect(payload.dentistIds).toHaveLength(2);

    // Saving closed the drawer; reopening starts from an empty selection again.
    fixture.componentInstance.openCreate();
    fixture.detectChanges();
    toggleDentist(root, 0);
    fixture.detectChanges();
    expect(dentistOptions(root)[0].getAttribute('aria-selected')).toBe('true');
  });

  // The duration is no longer a fixed menu of 30/45/60/90: the auxiliary writes the
  // minutes, and the label says so.
  it('CP-RF12-02: labels the field as «Duración (en minutos)» and saves the typed minutes', async () => {
    const root = await render();

    expect(text(root)).toContain('Duración (en minutos)');
    const input = root.querySelector<HTMLInputElement>('#procedimiento-duracion');
    expect(input?.inputMode).toBe('numeric');

    typeIntoName(root, 'Revisión');
    typeIntoDuration(root, '20');
    typeIntoPrice(root, '35000');
    toggleDentist(root);
    fixture.detectChanges();
    submit(root);
    await settle();
    fixture.detectChanges();

    expect(harness.calls.create).toHaveLength(1);
    expect(harness.calls.create[0]).toMatchObject({
      name: 'Revisión',
      durationMinutes: 20,
      priceCop: 35000,
    });
  });

  it('CP-RF12-02: the duration field only accepts digits, never text', async () => {
    const root = await render();
    const input = root.querySelector<HTMLInputElement>('#procedimiento-duracion');
    if (!input) throw new Error('Duration input not found');

    typeIntoDuration(root, '45abc');
    fixture.detectChanges();
    expect(input.value).toBe('45');

    typeIntoDuration(root, '12a3.5');
    fixture.detectChanges();
    expect(input.value).toBe('1235');

    typeIntoDuration(root, 'abc');
    fixture.detectChanges();
    expect(input.value).toBe('');

    typeIntoName(root, 'Revisión');
    toggleDentist(root);
    fixture.detectChanges();
    submit(root);
    fixture.detectChanges();

    expect(text(root)).toContain('Escribe la duración en minutos.');
    expect(harness.calls.create).toHaveLength(0);
  });

  it('CP-RF12-02: rejects a duration outside 5 to 480 minutes', async () => {
    const root = await render();

    typeIntoName(root, 'Revisión');
    toggleDentist(root);
    fixture.detectChanges();

    for (const duration of ['', '4', '481']) {
      typeIntoDuration(root, duration);
      fixture.detectChanges();
      submit(root);
      fixture.detectChanges();

      expect(text(root)).toContain(
        duration === ''
          ? 'Escribe la duración en minutos.'
          : 'La duración del procedimiento debe estar entre 5 y 480 minutos.',
      );
      expect(harness.calls.create).toHaveLength(0);
    }
  });

  it('narrows the list with the search box and explains when nothing matches', async () => {
    harness.procedures.set([
      { id: 1, name: 'Limpieza', durationMinutes: 30, priceCop: 30000, active: true, dentistIds: [1] },
      { id: 2, name: 'Calza (resina)', durationMinutes: 45, priceCop: 60000, active: true, dentistIds: [1] },
    ]);
    fixture = TestBed.createComponent(AdminProceduresPage);
    fixture.detectChanges();
    await settle();
    const root = fixture.nativeElement as HTMLElement;

    const search = root.querySelector<HTMLInputElement>('[data-testid="procedure-search"]');
    if (!search) throw new Error('Search input not found');

    typeInto(search, 'calza');
    await settle();
    fixture.detectChanges();

    expect(text(root)).toContain('Calza (resina)');
    expect(text(root)).not.toContain('Limpieza');

    typeInto(search, 'ortodoncia');
    await settle();
    fixture.detectChanges();

    expect(text(root)).toContain('No hay procedimientos que coincidan con la búsqueda.');
  });

  it('filters by the dentist who performs the procedure and shows his initials', async () => {
    const store = createFakeStore({ session: ASSISTANT_SESSION });
    store.dentistsState.set([
      { ...DENTISTS[0], id: '1' },
      { ...DENTISTS[1], id: '2' },
    ]);
    TestBed.overrideProvider(AppStore, { useValue: store });
    harness.procedures.set([
      { id: 1, name: 'Limpieza', durationMinutes: 30, priceCop: 30000, active: true, dentistIds: [1] },
      { id: 2, name: 'Calza (resina)', durationMinutes: 45, priceCop: 60000, active: true, dentistIds: [2] },
    ]);
    fixture = TestBed.createComponent(AdminProceduresPage);
    fixture.detectChanges();
    await settle();
    const root = fixture.nativeElement as HTMLElement;

    const filter = root.querySelector<HTMLSelectElement>(
      '[data-testid="procedure-dentist-filter"]',
    );
    if (!filter) throw new Error('Dentist filter not found');
    expect(Array.from(filter.options).map((option) => text(option))).toEqual([
      'Odontólogos',
      'Dra. Laura Villamizar',
      'Dr. Andrés Peña',
    ]);

    const plate = Array.from(
      root.querySelectorAll<HTMLElement>('[data-testid="dentist-avatar"]'),
    ).map((span) => text(span));
    expect(plate).toEqual(['LV', 'AP']);

    filter.value = '2';
    filter.dispatchEvent(new Event('change'));
    await settle();
    fixture.detectChanges();

    expect(text(root)).toContain('Calza (resina)');
    expect(text(root)).not.toContain('Limpieza');
  });

  it('CP-RF12-10: edits the name, duration and price of a procedure', async () => {
    harness.procedures.set([
      { id: 8, name: 'Limpieza', durationMinutes: 30, priceCop: 30000, active: true, dentistIds: [1] },
    ]);
    fixture = TestBed.createComponent(AdminProceduresPage);
    fixture.detectChanges();
    await settle();
    const root = fixture.nativeElement as HTMLElement;

    const edit = root.querySelector<HTMLButtonElement>('button[aria-label="Editar Limpieza"]');
    if (!edit) throw new Error('Edit button not found');
    edit.click();
    fixture.detectChanges();

    const name = root.querySelector<HTMLInputElement>('#procedimiento-editar-nombre');
    const duration = root.querySelector<HTMLInputElement>('#procedimiento-editar-duracion');
    const price = root.querySelector<HTMLInputElement>('#procedimiento-editar-precio');
    if (!name || !duration || !price) throw new Error('Edit fields not found');
    name.value = 'Limpieza profunda';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    duration.value = '45';
    duration.dispatchEvent(new Event('input', { bubbles: true }));
    price.value = '75000';
    price.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    submit(root);
    await settle();
    fixture.detectChanges();

    expect(harness.calls.update).toEqual([
      { id: 8, name: 'Limpieza profunda', durationMinutes: 45, priceCop: 75000 },
    ]);
  });

  it('asks before eliminating a procedure and lets the admin cancel', async () => {
    harness.procedures.set([
      { id: 7, name: 'Limpieza', durationMinutes: 30, priceCop: 30000, active: true, dentistIds: [1] },
    ]);
    fixture = TestBed.createComponent(AdminProceduresPage);
    fixture.detectChanges();
    await settle();
    const root = fixture.nativeElement as HTMLElement;

    const eliminate = root.querySelector<HTMLButtonElement>('button[aria-label="Eliminar Limpieza"]');
    if (!eliminate) throw new Error('Delete button not found');
    eliminate.click();
    fixture.detectChanges();

    const dialog = root.querySelector('dialog[open]') as HTMLDialogElement;
    expect(dialog).not.toBeNull();
    expect(text(dialog)).toContain('¿Eliminar Limpieza?');
    expect(text(dialog)).toContain('Las citas ya agendadas se conservan.');

    const cancel = Array.from(dialog.querySelectorAll('button')).find(
      button => text(button) === 'Cancelar',
    ) as HTMLButtonElement;
    cancel.click();
    await settle();
    fixture.detectChanges();
    expect(root.querySelector('dialog[open]')).toBeNull();
    expect(harness.calls.setActive).toEqual([]);

    eliminate.click();
    fixture.detectChanges();
    const confirm = Array.from(root.querySelectorAll('dialog[open] button')).find(
      button => text(button) === 'Sí, eliminar',
    ) as HTMLButtonElement;
    confirm.click();
    await settle();
    fixture.detectChanges();
    expect(harness.calls.setActive).toEqual([{ id: 7, active: false }]);
  });

  // New prototype behavior: the head subtitle counts the procedures the patients can see.
  it('tells how many procedures are active for the patients', async () => {
    harness.procedures.set([
      { id: 1, name: 'Limpieza', durationMinutes: 30, priceCop: 30000, active: true, dentistIds: [1] },
      { id: 2, name: 'Calza', durationMinutes: 45, priceCop: 60000, active: false, dentistIds: [1] },
    ]);
    const root = await renderList();

    expect(text(root)).toContain(
      '1 de 2 activos · Lo que actives aquí es lo que los pacientes ven al agendar.',
    );
  });

  // New prototype behavior: the KPI cards carry an icon tile each.
  it('shows the four summary cards with their icons', async () => {
    harness.procedures.set([
      { id: 1, name: 'Limpieza', durationMinutes: 30, priceCop: 30000, active: true, dentistIds: [1] },
    ]);
    const root = await renderList();

    const summary = root.querySelector('[aria-label="Resumen de procedimientos"]') as HTMLElement;
    expect(summary).not.toBeNull();
    expect(summary.querySelectorAll('app-icon').length).toBeGreaterThanOrEqual(4);
    const labels = Array.from(summary.querySelectorAll('p, span')).map(node => text(node));
    expect(labels).toContain('Visibles al público');
    expect(labels).toContain('Duración promedio');
    expect(labels).toContain('Tarifa promedio');
    expect(labels).toContain('Ocultos');
  });

  // New prototype behavior: the switch hides an active procedure, still confirming it.
  it('hides an active procedure from the patients through the visible switch', async () => {
    harness.procedures.set([
      { id: 11, name: 'Limpieza', durationMinutes: 30, priceCop: 30000, active: true, dentistIds: [1] },
    ]);
    const root = await renderList();

    const toggle = root.querySelector<HTMLButtonElement>('button[role="switch"]');
    if (!toggle) throw new Error('Visible switch not found');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Ocultar Limpieza a pacientes');

    toggle.click();
    fixture.detectChanges();
    const dialog = root.querySelector('dialog[open]') as HTMLDialogElement;
    expect(dialog).not.toBeNull();

    const confirm = Array.from(dialog.querySelectorAll('button')).find(
      button => text(button) === 'Sí, eliminar',
    ) as HTMLButtonElement;
    confirm.click();
    await settle();
    fixture.detectChanges();

    expect(harness.calls.setActive).toEqual([{ id: 11, active: false }]);
  });

  // New prototype behavior: the switch shows a hidden procedure again without a dialog.
  it('shows a hidden procedure again through the switch without confirming', async () => {
    harness.procedures.set([
      { id: 12, name: 'Calza', durationMinutes: 45, priceCop: 60000, active: false, dentistIds: [1] },
    ]);
    const root = await renderList();

    const toggle = root.querySelector<HTMLButtonElement>('button[role="switch"]');
    if (!toggle) throw new Error('Visible switch not found');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Mostrar Calza a pacientes');

    toggle.click();
    await settle();
    fixture.detectChanges();

    expect(root.querySelector('dialog[open]')).toBeNull();
    expect(harness.calls.setActive).toEqual([{ id: 12, active: true }]);
  });
});
