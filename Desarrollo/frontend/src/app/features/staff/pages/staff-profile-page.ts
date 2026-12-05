import { ChangePasswordForm } from '../components/change-password-form';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AppStore } from '../../../core/services/app-store.service';
import { AssistantProfilePage } from './assistant-profile-page';
import { DentistProfilePage } from './dentist-profile-page';

type ProfileTab = 'dentist' | 'assistant';

/**
 * «Mi perfil» owner. A user may hold a clinical role and an administrative one at the
 * same time, so the page shows one tab per profile the account owns. With a single role
 * the tabs disappear and the only profile is rendered directly.
 */
@Component({
  selector: 'app-staff-profile-page',
  imports: [DentistProfilePage, AssistantProfilePage, ChangePasswordForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (showProfileTabs()) {
      <div role="tablist" aria-label="Perfiles" class="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          role="tab"
          class="rounded-md border px-4 py-2 text-sm font-medium"
          [class.border-primary]="profileTab() === 'dentist'"
          [class.bg-primary]="profileTab() === 'dentist'"
          [class.text-primary-foreground]="profileTab() === 'dentist'"
          [attr.aria-selected]="profileTab() === 'dentist'"
          (click)="profileTab.set('dentist')"
        >
          Perfil de odontólogo
        </button>
        <button
          type="button"
          role="tab"
          class="rounded-md border px-4 py-2 text-sm font-medium"
          [class.border-primary]="profileTab() === 'assistant'"
          [class.bg-primary]="profileTab() === 'assistant'"
          [class.text-primary-foreground]="profileTab() === 'assistant'"
          [attr.aria-selected]="profileTab() === 'assistant'"
          (click)="profileTab.set('assistant')"
        >
          Perfil de auxiliar
        </button>
      </div>
    }
    @if (hasAnyProfile()) {
      @if (activeTab() === 'dentist') {
        <app-dentist-profile-page />
      } @else {
        <app-assistant-profile-page />
      }
    } @else {
      <section class="card" aria-labelledby="no-profile-title">
        <h2 id="no-profile-title" class="card-title">Sin perfil público</h2>
        <p class="mt-2 text-sm text-muted-foreground">
          Esta cuenta administra la clínica pero no atiende pacientes ni tiene un perfil
          de auxiliar. Puedes cambiar la contraseña aquí abajo.
        </p>
      </section>
    }
    <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <section class="card flex flex-col gap-4" aria-labelledby="change-password-title">
        <h2 id="change-password-title" class="card-title">Cambiar contraseña</h2>
        <app-change-password-form class="block max-w-md" />
      </section>
    </div>
  `,
})
export class StaffProfilePage {
  private readonly store = inject(AppStore);

  protected readonly profileTab = signal<ProfileTab>('dentist');
  protected readonly hasDentistProfile = computed(
    () => this.store.session()?.roles.includes('Odontóloga') ?? false,
  );
  protected readonly hasAssistantProfile = computed(
    () => this.store.session()?.roles.includes('Auxiliar administrativa') ?? false,
  );
  protected readonly hasAnyProfile = computed(
    () => this.hasDentistProfile() || this.hasAssistantProfile(),
  );
  protected readonly showProfileTabs = computed(
    () => this.hasDentistProfile() && this.hasAssistantProfile(),
  );
  protected readonly activeTab = computed<ProfileTab>(() => {
    if (this.showProfileTabs()) return this.profileTab();
    return this.hasDentistProfile() ? 'dentist' : 'assistant';
  });
}
