import { TestBed } from '@angular/core/testing';
import { ApiError } from '../../../core/api/api-error';
import { settle, text } from '../../../shared/testing/dom';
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

class FakeStaffAdminApi {
  members: StaffMember[] = [];
  createError: unknown = null;
  updateError: unknown = null;
  resendError: unknown = null;
  readonly list = vi.fn(async (): Promise<StaffMember[]> => this.members);
  readonly resendVerification = vi.fn(async (_id: number): Promise<void> => {
    if (this.resendError) throw this.resendError;
  });

  async create(): Promise<StaffMember> {
    if (this.createError) throw this.createError;
    return this.members[0];
  }

  async update(): Promise<StaffMember> {
    if (this.updateError) throw this.updateError;
    throw new Error('update is not expected in this test');
  }

  async setActive(): Promise<StaffMember> {
    throw new Error('setActive is not expected in this test');
  }
}

describe('AdminStaffPage', () => {
  let api: FakeStaffAdminApi;

  beforeEach(() => {
    api = new FakeStaffAdminApi();
    TestBed.configureTestingModule({
      providers: [{ provide: StaffAdminApi, useValue: api }],
    });
  });

  it('CP-RF13-08: asks for the specialty only when the new member is an odontólogo', async () => {
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.componentInstance.openCreate();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-testid="staff-specialty"]')).toBeNull();

    fixture.componentInstance.setRole('ODONTOLOGO');
    fixture.detectChanges();

    expect(element.querySelector('[data-testid="staff-specialty"]')).not.toBeNull();
  });

  it('S22: keeps the email on one line and cuts the rest with an ellipsis', async () => {
    api.members = [VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const email = Array.from(el.querySelectorAll<HTMLElement>('tbody tr td span')).find(
      (span) => span.textContent?.trim() === VERIFIED.email,
    ) as HTMLElement;
    expect(email.className).toContain('truncate');
    expect(email.className).toContain('whitespace-nowrap');
    expect(email.className).toContain('max-w-');
    // The whole address stays reachable in the tooltip.
    expect(email.getAttribute('title')).toBe(VERIFIED.email);
  });

  it('S23: puts Editar and Desactivar side by side and the resend below them', async () => {
    api.members = [PENDING];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const actions = el.querySelector('tbody tr td:last-child > div') as HTMLElement;
    const mainRow = actions.firstElementChild as HTMLElement;
    expect(Array.from(mainRow.querySelectorAll('button')).map((button) => text(button))).toEqual([
      'Editar',
      'Desactivar',
    ]);
    const resend = Array.from(actions.querySelectorAll('button')).find((button) =>
      text(button).startsWith('Reenviar'),
    ) as HTMLButtonElement;
    expect(resend).toBeDefined();
    expect(resend.parentElement).toBe(actions);

    // The pending plate stays on one line and hugs its text.
    const pending = Array.from(el.querySelectorAll('span')).find(
      (span) => text(span) === 'Pendiente de verificación',
    ) as HTMLElement;
    expect(pending.className).toContain('whitespace-nowrap');
    expect(pending.className).toContain('self-start');
  });

  // S3: the panel has to say which accounts cannot sign in yet.
  it('marks the pending account and offers the resend only for it', async () => {
    api.members = [PENDING, VERIFIED];
    const fixture = TestBed.createComponent(AdminStaffPage);
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(text(element)).toContain('Pendiente de verificación');
    const resend = Array.from(element.querySelectorAll('button')).filter(button =>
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
});
