import { TestBed } from '@angular/core/testing';
import { ApiError } from '../../../core/api/api-error';
import { AppStore } from '../../../core/services/app-store.service';
import { settle, text, typeInto } from '../../../shared/testing/dom';
import { ASSISTANT_SESSION } from '../../../shared/testing/session';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { StaffAdminApi, StaffMember } from '../data/staff-admin-api';
import { AdminStaffPage } from './admin-staff-page';

const PENDING: StaffMember = {
  id: 2,
  name: 'Marta Gómez',
  email: 'marta.gomez@villadent.test',
  role: 'AUXILIAR',
  active: true,
  dentistId: null,
  specialty: null,
  emailVerified: false,
};

const VERIFIED: StaffMember = {
  id: 3,
  name: 'Andrés Peña',
  email: 'andres.pena@villadent.test',
  role: 'ODONTOLOGO',
  active: true,
  dentistId: 8,
  specialty: 'Ortodoncia',
  emailVerified: true,
};

function manyMembers(count = 12): StaffMember[] {
  return Array.from({ length: count }, (_, index) => ({
    ...VERIFIED,
    id: 100 + index,
    name: `Persona ${index + 1}`,
    email: `persona${index + 1}@villadent.test`,
    dentistId: 100 + index,
  }));
}

class FakeStaffAdminApi {
  members: StaffMember[] = [];
  createError: unknown = null;
  updateError: unknown = null;
  resendError: unknown = null;
  setActiveError: unknown = null;
  createPayload: unknown = null;
  updatePayload: unknown = null;
  readonly list = vi.fn(async (): Promise<StaffMember[]> => this.members);
  readonly resendVerification = vi.fn(async (_id: number): Promise<void> => {
    if (this.resendError) throw this.resendError;
  });
  readonly setActive = vi.fn(async (id: number, active: boolean): Promise<StaffMember> => {
    if (this.setActiveError) throw this.setActiveError;
    return { ...VERIFIED, id, active };
  });

  async create(payload: unknown): Promise<StaffMember> {
    this.createPayload = payload;
    if (this.createError) throw this.createError;
    return this.members[0];
  }

  async update(_id: number, payload: unknown): Promise<StaffMember> {
    this.updatePayload = payload;
    if (this.updateError) throw this.updateError;
    return this.members[0];
  }
}

describe('AdminStaffPage', () => {
  let api: FakeStaffAdminApi;

  beforeEach(() => {
    api = new FakeStaffAdminApi();
    TestBed.configureTestingModule({
      providers: [
        { provide: StaffAdminApi, useValue: api },
        provideFakeStore(createFakeStore({ session: ASSISTANT_SESSION })),
      ],
    });
  });

  it('CP-RF13-08: asks for the specialty only when the new member is an odontólogo', async () => {
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.componentInstance.openCreate();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-testid="staff-specialty"]')).toBeNull();

    fixture.componentInstance.setRoles(['ODONTOLOGO']);
    fixture.detectChanges();

    expect(element.querySelector('[data-testid="staff-specialty"]')).not.toBeNull();
  });

  it('CP-RF13-08: saves an odontólogo without a specialty', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.componentInstance.openCreate();
    fixture.componentInstance.name.set('Dra. Sin Especialidad');
    fixture.componentInstance.email.set('sin.especialidad@villadent.test');
    fixture.componentInstance.password.set('clave-segura');
    fixture.componentInstance.setRoles(['ODONTOLOGO']);
    fixture.componentInstance.specialty.set('');
    fixture.detectChanges();

    await fixture.componentInstance.submit();

    expect(api.createPayload).toMatchObject({ roles: ['ODONTOLOGO'], specialty: '' });
  });

  it('CP-RF13-15: clears the specialty of an existing odontólogo', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.componentInstance.startEdit(VERIFIED);
    fixture.componentInstance.specialty.set('');
    fixture.detectChanges();

    await fixture.componentInstance.submit();

    expect(api.updatePayload).toMatchObject({ specialty: '' });
  });

  it('S22: keeps the email on one line and cuts the rest with an ellipsis', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const email = Array.from(el.querySelectorAll<HTMLElement>('article p')).find(
      (paragraph) => paragraph.textContent?.trim() === VERIFIED.email,
    ) as HTMLElement;
    expect(email.className).toContain('truncate');
    // The whole address stays reachable in the tooltip.
    expect(email.getAttribute('title')).toBe(VERIFIED.email);
  });

  it('S23: puts Editar and Eliminar side by side and the resend below them', async () => {
    api.members = [PENDING];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const actions = el.querySelector('article > div:last-child') as HTMLElement;
    expect(Array.from(actions.querySelectorAll('button')).map((button) => text(button))).toEqual([
      'Editar',
      'Eliminar',
      'Reenviar verificación',
    ]);

    // The pending plate stays on one line and hugs its text.
    const pending = Array.from(el.querySelectorAll('span')).find(
      (span) => text(span) === 'Pendiente de verificación' && span.className.includes('rounded-full'),
    ) as HTMLElement;
    expect(pending.className).toContain('whitespace-nowrap');
  });

  // S3: the panel has to say which accounts cannot sign in yet.
  it('stacks each account as a card on a phone, with its actions inside the card', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const cards = element.querySelector('[data-testid="staff-cards"]') as HTMLElement;
    expect(cards.querySelectorAll('article')).toHaveLength(1);
    expect(text(cards)).toContain('Andrés Peña');
    expect(text(cards)).toContain('andres.pena@villadent.test');
    expect(text(cards)).toContain('Odontólogo');
    expect(Array.from(cards.querySelectorAll('button')).map((button) => text(button))).toEqual([
      'Editar',
      'Eliminar',
    ]);
  });

  it('marks the pending account and offers the resend only for it', async () => {
    api.members = [PENDING, VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(text(element)).toContain('Pendiente de verificación');
    const resend = Array.from(element.querySelectorAll('article button')).filter(button =>
      text(button).includes('Reenviar verificación'),
    );
    expect(resend).toHaveLength(1);
    expect(resend[0].getAttribute('aria-label')).toBe('Reenviar verificación a Marta Gómez');
  });

  it('resends the link and tells the destination address', async () => {
    api.members = [PENDING, VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const resend = Array.from(element.querySelectorAll('button')).find(button =>
      text(button).includes('Reenviar verificación'),
    ) as HTMLButtonElement;
    resend.click();
    await settle();
    fixture.detectChanges();

    expect(api.resendVerification).toHaveBeenCalledWith(PENDING.id);
    expect(text(element)).toContain(
      'Reenviamos la verificación a marta.gomez@villadent.test.',
    );
  });

  // S4: the account already exists, so the form cannot look like a failed creation.
  it('explains that the account exists when the confirmation mail did not leave', async () => {
    api.createError = new ApiError(
      502,
      'EMAIL_DELIVERY_FAILED',
      'No se pudo enviar el correo. Intenta de nuevo.',
    );
    const fixture = TestBed.createComponent(AdminStaffPage);
    const page = fixture.componentInstance;
    await page.load();
    page.openCreate();
    page.name.set('Marta Gómez');
    page.email.set('marta.gomez@villadent.test');
    page.password.set('secreta');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    await page.submit();
    fixture.detectChanges();

    expect(text(element)).toContain(
      'La cuenta quedó creada, pero el correo de verificación no salió. ' +
        'Usa «Reenviar verificación».',
    );
    expect(page.formOpen()).toBe(false);
    expect(api.list).toHaveBeenCalledTimes(3);
  });

  // S5: the edit is saved even when the confirmation mail could not leave.
  it('tells the edit was saved when the verification mail did not leave', async () => {
    api.members = [VERIFIED];
    api.updateError = new ApiError(
      502,
      'EMAIL_DELIVERY_FAILED',
      'No se pudo enviar el correo. Intenta de nuevo.',
    );
    const fixture = TestBed.createComponent(AdminStaffPage);
    const page = fixture.componentInstance;
    await page.load();
    page.startEdit(VERIFIED);
    page.email.set('nueva@villadent.test');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    await page.submit();
    fixture.detectChanges();

    expect(text(element)).toContain(
      'Los cambios se guardaron, pero el correo de verificación no salió. ' +
        'Usa «Reenviar verificación».',
    );
    expect(page.formOpen()).toBe(false);
  });

  // S3: a verified account needs no action; the badge and the resend are only for pending ones.
  it('a verified account gets neither the badge nor the resend', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(text(element)).not.toContain('Pendiente de verificación');
    expect(text(element)).not.toContain('Reenviar verificación');
  });

  it('reports the backend message when the resend is refused', async () => {
    api.members = [PENDING];
    api.resendError = new ApiError(
      409,
      'EMAIL_ALREADY_VERIFIED',
      'El correo de este usuario ya está verificado.',
    );
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const resend = Array.from(element.querySelectorAll('button')).find(button =>
      text(button).includes('Reenviar verificación'),
    ) as HTMLButtonElement;
    resend.click();
    await settle();
    fixture.detectChanges();

    expect(text(element)).toContain('El correo de este usuario ya está verificado.');
    expect(text(element)).not.toContain('Reenviamos la verificación');
  });

  it('CP-RF13-08: creates an administrator who also attends patients', async () => {
    api.members = [{ ...PENDING, role: 'ADMIN', roles: ['ADMIN'] }];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.componentInstance.openCreate();
    fixture.componentInstance.name.set('Dueña');
    fixture.componentInstance.email.set('duena@villadent.test');
    fixture.componentInstance.password.set('clave-segura');
    fixture.componentInstance.setRoles(['ADMIN', 'ODONTOLOGO']);
    fixture.componentInstance.specialty.set('Ortodoncia');
    fixture.detectChanges();

    await fixture.componentInstance.submit();

    expect(api.createPayload).toMatchObject({
      roles: ['ADMIN', 'ODONTOLOGO'],
      specialty: 'Ortodoncia',
    });
  });

  it('CP-RF13-08: changes the roles from the edit form', async () => {
    const member: StaffMember = {
      ...PENDING,
      role: 'AUXILIAR',
      roles: ['AUXILIAR'],
    };
    api.members = [member];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.componentInstance.startEdit(member);
    fixture.componentInstance.setRoles(['ADMIN']);
    fixture.detectChanges();

    await fixture.componentInstance.submit();

    expect(api.updatePayload).toMatchObject({ roles: ['ADMIN'] });
  });

  it('CP-RF13-08: editing only the identity keeps AUXILIAR and ADMIN together', async () => {
    const member: StaffMember = {
      ...PENDING,
      role: 'AUXILIAR',
      roles: ['AUXILIAR', 'ADMIN'],
    };
    api.members = [member];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.componentInstance.startEdit(member);
    fixture.componentInstance.name.set('Marta Gómez Actualizada');
    fixture.detectChanges();

    await fixture.componentInstance.submit();

    expect(api.updatePayload).toMatchObject({
      name: 'Marta Gómez Actualizada',
      roles: ['AUXILIAR', 'ADMIN'],
    });
  });

  it('narrows the team with the search box and goes back to the first page', async () => {
    api.members = manyMembers();
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    typeInto(element.querySelector('[data-testid="staff-search"]') as HTMLInputElement, '12');
    await settle();
    fixture.detectChanges();

    const rows = Array.from(
      element.querySelectorAll<HTMLElement>('[data-testid="staff-cards"] article'),
    );
    expect(rows).toHaveLength(1);
    expect(text(rows[0])).toContain('Persona 12');
  });

  it('filters by role and explains when nobody matches', async () => {
    api.members = [VERIFIED, PENDING];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const filter = element.querySelector('[data-testid="staff-role-filter"]') as HTMLSelectElement;
    filter.value = 'ODONTOLOGO';
    filter.dispatchEvent(new Event('change'));
    await settle();
    fixture.detectChanges();

    const rows = () =>
      Array.from(element.querySelectorAll<HTMLElement>('[data-testid="staff-cards"] article'));
    expect(rows()).toHaveLength(1);
    expect(text(rows()[0])).toContain('Andrés Peña');
    expect(text(rows()[0])).not.toContain('Marta Gómez');

    filter.value = 'ADMIN';
    filter.dispatchEvent(new Event('change'));
    await settle();
    fixture.detectChanges();

    expect(rows()).toHaveLength(0);
    expect(text(element)).toContain('No hay cuentas que coincidan con la búsqueda.');
  });

  it('shows the initials plate and one pill per role in the card', async () => {
    api.members = [{ ...VERIFIED, roles: ['ADMIN', 'ODONTOLOGO'] }];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const plate = Array.from(element.querySelectorAll<HTMLElement>('article span')).find(
      (span) => text(span) === 'AP',
    ) as HTMLElement;
    expect(plate.className).toContain('rounded-full');
    expect(plate.getAttribute('aria-hidden')).toBe('true');

    const pills = Array.from(
      element.querySelectorAll<HTMLElement>('article > div:nth-child(3) span'),
    ).filter(
      (span) => ['Administrador', 'Odontólogo'].includes(text(span)),
    );
    expect(pills.map((pill) => text(pill))).toEqual(['Administrador', 'Odontólogo']);
    for (const pill of pills) expect(pill.className).toContain('rounded-full');
  });

  it('folds the role filter behind the filter button on a phone', async () => {
    api.members = [VERIFIED, PENDING];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const toggle = element.querySelector('[data-testid="staff-filter-toggle"]') as HTMLButtonElement;
    const panel = element.querySelector('#staff-filters') as HTMLElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(panel.className).toContain('hidden');

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(panel.className).not.toContain('hidden');

    const filter = element.querySelector('[data-testid="staff-role-filter"]') as HTMLSelectElement;
    filter.value = 'ODONTOLOGO';
    filter.dispatchEvent(new Event('change'));
    await settle();
    fixture.detectChanges();

    // Choosing a role puts the selector back behind the button.
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the search and the role filter in one row from lg, the label inside the field', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    // From lg (a laptop narrower than xl included) the filter is not behind a button.
    const toggle = element.querySelector('[data-testid="staff-filter-toggle"]') as HTMLElement;
    expect(toggle.className).toContain('lg:hidden');
    const panel = element.querySelector('#staff-filters') as HTMLElement;
    expect(panel.className).toContain('lg:flex');

    const select = element.querySelector('[data-testid="staff-role-filter"]') as HTMLSelectElement;
    const field = select.parentElement as HTMLElement;
    expect(field.className).toContain('lg:w-72');
    // The label rides inside the control, as in the reference, not beside it.
    expect(text(field.querySelector('span') as HTMLElement)).toBe('Filtrar por rol:');
    expect(select.className).toContain('pl-[7.5rem]');
    // The chosen role is what the field shows.
    expect(select.value).toBe('');
    expect(text(select.selectedOptions[0])).toBe('Todos');
  });

  it('shows the role, the specialty and the state as pills on the card', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const cards = element.querySelector('[data-testid="staff-cards"]') as HTMLElement;
    const labels = Array.from(cards.querySelectorAll('span')).map((span) => text(span));
    expect(labels).toContain('Odontólogo');
    expect(labels).toContain('Ortodoncia');
    expect(labels).toContain('Activo');
    // The footer carries the two actions, as text buttons.
    expect(Array.from(cards.querySelectorAll('button')).map((button) => text(button))).toEqual([
      'Editar',
      'Eliminar',
    ]);
  });

  it('paginates the team in pages of ten', async () => {
    api.members = manyMembers();
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const rows = () =>
      Array.from(element.querySelectorAll<HTMLElement>('[data-testid="staff-cards"] article'));
    expect(rows()).toHaveLength(10);
    expect(text(element)).toContain('Mostrando 1 a 10 de 12');
    expect(text(element)).toContain('Página 1 de 2');

    const next = Array.from(element.querySelectorAll('button')).find(button =>
      text(button).includes('Siguiente'),
    ) as HTMLButtonElement;
    next.click();
    await settle();
    fixture.detectChanges();

    expect(rows()).toHaveLength(2);
    expect(text(element)).toContain('Mostrando 11 a 12 de 12');
    expect(text(element)).toContain('Página 2 de 2');
    expect(next.disabled).toBe(true);

    const previous = Array.from(element.querySelectorAll('button')).find(button =>
      text(button).includes('Anterior'),
    ) as HTMLButtonElement;
    previous.click();
    await settle();
    fixture.detectChanges();

    expect(rows()).toHaveLength(10);
    expect(text(element)).toContain('Mostrando 1 a 10 de 12');
  });

  it('clears the deactivation confirmation when the page changes', async () => {
    api.members = manyMembers();
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const deactivate = Array.from(element.querySelectorAll('button')).find(
      button => text(button) === 'Eliminar',
    ) as HTMLButtonElement;
    deactivate.click();
    await settle();
    fixture.detectChanges();

    expect(element.querySelector('dialog[open]')).not.toBeNull();

    const next = Array.from(element.querySelectorAll('button')).find(button =>
      text(button).includes('Siguiente'),
    ) as HTMLButtonElement;
    next.click();
    await settle();
    fixture.detectChanges();

    expect(element.querySelector('dialog[open]')).toBeNull();
  });

  it('offers no deactivate action when the session cannot deactivate staff', async () => {
    // CP-RF09-01: a permission the session lacks cannot appear as an available action.
    const store = createFakeStore({
      session: { ...ASSISTANT_SESSION, permissions: ['agenda:ver_todas', 'perfil:editar'] },
    });
    TestBed.overrideProvider(AppStore, { useValue: store });
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const buttons = Array.from(element.querySelectorAll('button')).map((button) => text(button));
    expect(buttons).toContain('Editar');
    expect(buttons).not.toContain('Eliminar');
  });

  it('grays the deactivate action for the signed-in account', async () => {
    // PENDING is the account of the session (`userId` 2): the API refuses to deactivate it.
    api.members = [PENDING];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const buttons = Array.from(element.querySelectorAll('button')).filter(
      (button) => text(button) === 'Eliminar',
    );
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('title')).toContain('tu propia cuenta');
      expect(button.className).not.toContain('destructive');
    }
  });

  it('grays the deactivate action for the last active administrator', async () => {
    api.members = [{ ...VERIFIED, id: 9, name: 'Dueña', role: 'ADMIN', roles: ['ADMIN'] }];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const buttons = Array.from(element.querySelectorAll('button')).filter(
      (button) => text(button) === 'Eliminar',
    );
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('title')).toContain('último administrador');
    }
  });

  it('keeps the action enabled for an administrator while another active one exists', async () => {
    api.members = [
      { ...VERIFIED, id: 9, name: 'Dueña', role: 'ADMIN', roles: ['ADMIN'] },
      { ...VERIFIED, id: 10, name: 'Segundo', email: 'segundo@villadent.test', roles: ['ADMIN'] },
    ];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const buttons = Array.from(element.querySelectorAll('button')).filter(
      (button) => text(button) === 'Eliminar',
    );
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expect(button.disabled).toBe(false);
  });

  it('asks before eliminating and lets the admin cancel', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const deactivate = Array.from(element.querySelectorAll('button')).find(
      button => text(button) === 'Eliminar',
    ) as HTMLButtonElement;
    deactivate.click();
    await settle();
    fixture.detectChanges();

    const dialog = element.querySelector('dialog[open]') as HTMLDialogElement;
    expect(dialog).not.toBeNull();
    expect(text(dialog)).toContain('¿Eliminar a Andrés Peña?');

    const cancel = Array.from(dialog.querySelectorAll('button')).find(
      button => text(button) === 'Cancelar',
    ) as HTMLButtonElement;
    cancel.click();
    await settle();
    fixture.detectChanges();
    expect(element.querySelector('dialog[open]')).toBeNull();
    expect(api.setActive).not.toHaveBeenCalled();

    deactivate.click();
    await settle();
    fixture.detectChanges();
    const confirm = Array.from(element.querySelectorAll('dialog[open] button')).find(
      button => text(button) === 'Sí, eliminar',
    ) as HTMLButtonElement;
    confirm.click();
    await settle();
    fixture.detectChanges();

    expect(api.setActive).toHaveBeenCalledWith(VERIFIED.id, false);
    expect(text(element)).toContain('Se eliminó la cuenta (desactivada) sin borrar su historial.');
  });
});
