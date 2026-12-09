import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { settle, text, typeInto } from '../../../shared/testing/dom';
import { ChangePasswordDialog } from './change-password-dialog';

describe('ChangePasswordDialog', () => {
  let fixture: ComponentFixture<ChangePasswordDialog>;
  let el: HTMLElement;
  let requestPasswordChangeCode = vi.fn();
  let confirmPasswordChangeCode = vi.fn();
  let changed = vi.fn();

  beforeEach(() => {
    requestPasswordChangeCode = vi.fn().mockResolvedValue(undefined);
    confirmPasswordChangeCode = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: ClinicApi, useValue: { requestPasswordChangeCode, confirmPasswordChangeCode } },
      ],
    });
    fixture = TestBed.createComponent(ChangePasswordDialog);
    changed = vi.fn();
    fixture.componentInstance.changed.subscribe(() => changed());
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  function type(id: string, value: string): void {
    typeInto(el.querySelector('#' + id) as HTMLInputElement, value);
    fixture.detectChanges();
  }

  async function submit(): Promise<void> {
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();
  }

  /** Walks step 1 so the cases that need the code form start there. */
  async function reachCodeStep(): Promise<void> {
    type('password-change-current', 'current-password');
    await submit();
  }

  it('requests a code, confirms it and emits `changed`', async () => {
    type('password-change-current', 'current-password');
    await submit();

    expect(requestPasswordChangeCode).toHaveBeenCalledWith('current-password');
    expect(text(el)).toContain('Te enviamos un código a tu correo.');

    type('password-change-code', '123456');
    type('new-password', 'new-password');
    type('confirm-password', 'new-password');
    await submit();

    expect(confirmPasswordChangeCode).toHaveBeenCalledWith('123456', 'new-password');
    expect(changed).toHaveBeenCalledOnce();
    expect(text(el)).toContain('Actualizamos tu contraseña.');
  });

  it('shows the wrong current-password message and lets the user retry', async () => {
    requestPasswordChangeCode.mockRejectedValueOnce(
      new ApiError(400, 'INVALID_CURRENT_PASSWORD', 'La contraseña actual no es correcta.'),
    );
    type('password-change-current', 'wrong-password');
    await submit();

    expect(text(el.querySelector('[role="alert"]') as HTMLElement)).toBe(
      'La contraseña actual no es correcta.',
    );
    expect(el.querySelector('#password-change-code')).toBeNull();

    requestPasswordChangeCode.mockResolvedValueOnce(undefined);
    await submit();
    expect(text(el)).toContain('Te enviamos un código a tu correo.');
  });

  it('shows the wrong code message from the API', async () => {
    await reachCodeStep();
    confirmPasswordChangeCode.mockRejectedValueOnce(
      new ApiError(400, 'INVALID_CODE', 'El código no es correcto o venció. Solicita uno nuevo.'),
    );
    type('password-change-code', '000000');
    type('new-password', 'new-password');
    type('confirm-password', 'new-password');
    await submit();

    expect(text(el.querySelector('[role="alert"]') as HTMLElement)).toBe(
      'El código no es correcto o venció. Solicita uno nuevo.',
    );
    expect(changed).not.toHaveBeenCalled();
  });
});
