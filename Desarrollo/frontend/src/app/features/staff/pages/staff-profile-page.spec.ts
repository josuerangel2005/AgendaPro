import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ASSISTANT_SESSION, BOTH_SESSION, DENTIST_SESSION } from '../../../shared/testing/session';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { settle } from '../../../shared/testing/dom';
import { StaffProfilePage } from './staff-profile-page';

describe('StaffProfilePage', () => {
  async function render(session = BOTH_SESSION): Promise<{ fixture: ComponentFixture<StaffProfilePage>; el: HTMLElement }> {
    const store = createFakeStore({ session });
    TestBed.configureTestingModule({ providers: [provideFakeStore(store)] });
    const fixture = TestBed.createComponent(StaffProfilePage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows both profile tabs when the account owns both functions', async () => {
    const { el } = await render();
    const tabs = el.querySelectorAll('[aria-label="Perfiles"] [role="tab"]');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].textContent).toContain('Perfil de odontólogo');
    expect(tabs[1].textContent).toContain('Perfil de auxiliar');
  });

  it('hides the tabs and shows the dentist profile for a dentist only', async () => {
    const { el } = await render(DENTIST_SESSION);
    expect(el.querySelectorAll('[aria-label="Perfiles"] [role="tab"]')).toHaveLength(0);
    expect(el.querySelector('app-dentist-profile-page')).not.toBeNull();
    expect(el.querySelector('app-assistant-profile-page')).toBeNull();
  });

  it('hides the tabs and shows the assistant profile for an assistant only', async () => {
    const { el } = await render(ASSISTANT_SESSION);
    expect(el.querySelectorAll('[aria-label="Perfiles"] [role="tab"]')).toHaveLength(0);
    expect(el.querySelector('app-assistant-profile-page')).not.toBeNull();
    expect(el.querySelector('app-dentist-profile-page')).toBeNull();
  });

  it('switches to the assistant profile when its tab is selected', async () => {
    const { fixture, el } = await render();
    const tabs = el.querySelectorAll('[aria-label="Perfiles"] [role="tab"]');
    (tabs[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('app-assistant-profile-page')).not.toBeNull();
    expect(el.querySelector('app-dentist-profile-page')).toBeNull();
  });

  it('shows only the dentist profile for an ADMIN+ODONT account', async () => {
    const adminDentist = {
      ...BOTH_SESSION,
      role: 'Odontóloga' as const,
      roles: ['Odontóloga', 'Administrador'] as ('Odontóloga' | 'Administrador')[],
    };
    const { el } = await render(adminDentist);
    expect(el.querySelectorAll('[aria-label="Perfiles"] [role="tab"]')).toHaveLength(0);
    expect(el.querySelector('app-dentist-profile-page')).not.toBeNull();
    expect(el.querySelector('app-assistant-profile-page')).toBeNull();
  });

  it('shows an empty state for an administrator without a public profile', async () => {
    const adminOnly = {
      ...BOTH_SESSION,
      role: 'Administrador' as const,
      roles: ['Administrador'] as 'Administrador'[],
    };
    const { el } = await render(adminOnly);
    expect(el.querySelector('app-dentist-profile-page')).toBeNull();
    expect(el.querySelector('app-assistant-profile-page')).toBeNull();
    expect(el.textContent).toContain('Sin perfil público');
  });

  it('splits the page into a basic and an advanced section', async () => {
    const { el } = await render();
    const tabs = Array.from(
      el.querySelectorAll<HTMLElement>('[aria-label="Secciones de Mi perfil"] [role="tab"]'),
    );
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      'Configuración básica',
      'Avanzado',
    ]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');
  });

  it('keeps the password behind the advanced section', async () => {
    const { fixture, el } = await render();
    const basic = el.querySelector<HTMLElement>('#perfil-seccion-panel-basic')!;
    const advanced = el.querySelector<HTMLElement>('#perfil-seccion-panel-advanced')!;
    expect(basic.hidden).toBe(false);
    expect(advanced.hidden).toBe(true);
    expect(basic.querySelector('app-dentist-profile-page')).not.toBeNull();
    expect(advanced.querySelector('#security-title')).not.toBeNull();

    (el.querySelector('#perfil-seccion-tab-advanced') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(basic.hidden).toBe(true);
    expect(advanced.hidden).toBe(false);
    expect(el.querySelector('#perfil-seccion-tab-advanced')!.getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('moves between the sections with the arrow keys', async () => {
    const { fixture, el } = await render(DENTIST_SESSION);
    const tabs = el.querySelectorAll<HTMLElement>('[aria-label="Secciones de Mi perfil"] [role="tab"]');
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(el.querySelector('#perfil-seccion-tab-advanced')!.getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('keeps the profile form mounted while the advanced section is open', async () => {
    const { fixture, el } = await render(DENTIST_SESSION);
    const form = el.querySelector('app-dentist-profile-page');
    (el.querySelector('#perfil-seccion-tab-advanced') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('app-dentist-profile-page')).toBe(form);
  });
});
