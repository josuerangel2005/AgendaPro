import { ChangePasswordDialog } from '../components/change-password-dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { AssistantProfilePage } from './assistant-profile-page';
import { DentistProfilePage } from './dentist-profile-page';

type ProfileTab = 'dentist' | 'assistant';
type ProfileSection = 'basic' | 'advanced';

const PROFILE_SECTIONS: readonly { id: ProfileSection; label: string }[] = [
  { id: 'basic', label: 'Configuración básica' },
  { id: 'advanced', label: 'Avanzado' },
];

/**
 * «Mi perfil» owner. A user may hold a clinical role and an administrative one at the
 * same time, so the page shows one tab per profile the account owns. With a single role
 * the tabs disappear and the only profile is rendered directly.
 */
@Component({
  selector: 'app-staff-profile-page',
  imports: [DentistProfilePage, AssistantProfilePage, BigButton, ChangePasswordDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="tablist"
      aria-label="Secciones de Mi perfil"
      class="mb-6 flex flex-wrap gap-1 border-b border-border"
    >
      @for (entry of SECTIONS; track entry.id) {
        <button
          type="button"
          role="tab"
          [id]="sectionTabId(entry.id)"
          [attr.aria-controls]="sectionPanelId(entry.id)"
          [attr.aria-selected]="section() === entry.id"
          [attr.tabindex]="section() === entry.id ? 0 : -1"
          [class]="sectionTabClass(entry.id)"
          (click)="openSection(entry.id)"
          (keydown)="onSectionKey($event, entry.id)"
        >
          {{ entry.label }}
        </button>
      }
    </div>
    <div
      role="tabpanel"
      [id]="sectionPanelId('basic')"
      [attr.aria-labelledby]="sectionTabId('basic')"
      [hidden]="section() !== 'basic'"
    >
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
            de auxiliar. Puedes cambiar tu contraseña desde la pestaña Avanzado.
          </p>
        </section>
      }
    </div>
    <div
      role="tabpanel"
      [id]="sectionPanelId('advanced')"
      [attr.aria-labelledby]="sectionTabId('advanced')"
      [hidden]="section() !== 'advanced'"
    >
      <section
        class="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        aria-labelledby="security-title"
      >
        <div class="flex flex-col gap-1">
          <h2 id="security-title" class="card-title">Seguridad</h2>
          <p class="text-sm text-muted-foreground">
            Cambia tu contraseña con un código que te enviamos por correo.
          </p>
        </div>
        <button
          type="button"
          appBigButton
          variant="secondary"
          class="self-start sm:shrink-0"
          (click)="passwordDialogOpen.set(true)"
        >
          Cambiar contraseña
        </button>
      </section>
    </div>
    @if (passwordDialogOpen()) {
      <app-change-password-dialog (closed)="passwordDialogOpen.set(false)" />
    }
  `,
})
export class StaffProfilePage {
  private readonly store = inject(AppStore);

  protected readonly SECTIONS = PROFILE_SECTIONS;
  protected readonly section = signal<ProfileSection>('basic');
  protected readonly profileTab = signal<ProfileTab>('dentist');
  protected readonly passwordDialogOpen = signal(false);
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

  protected sectionTabId(id: ProfileSection): string {
    return `perfil-seccion-tab-${id}`;
  }

  protected sectionPanelId(id: ProfileSection): string {
    return `perfil-seccion-panel-${id}`;
  }

  protected sectionTabClass(id: ProfileSection): string {
    const base =
      'flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
    return id === this.section()
      ? `${base} border-primary text-foreground`
      : `${base} border-border text-muted-foreground hover:text-foreground`;
  }

  protected openSection(id: ProfileSection): void {
    this.section.set(id);
  }

  protected onSectionKey(event: KeyboardEvent, id: ProfileSection): void {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const last = PROFILE_SECTIONS.length - 1;
    const current = PROFILE_SECTIONS.findIndex((entry) => entry.id === id);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : event.key === 'ArrowRight'
            ? (current + 1) % PROFILE_SECTIONS.length
            : (current + last) % PROFILE_SECTIONS.length;
    this.section.set(PROFILE_SECTIONS[next].id);
    const list = (event.currentTarget as HTMLElement).parentElement;
    Array.from(list?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])[next]?.focus();
  }
}
