import { Injectable, computed, inject, signal } from '@angular/core';
import { ClinicApi } from '../api/clinic-api';
import { OnboardingChecklistItemDto } from '../api/api.types';
import { AppStore } from './app-store.service';

/**
 * S6 / CP-RF18-05: one copy of «Primeros pasos» shared by the card of the clinic
 * settings and the indicator of the header. The server owns the rows, their labels
 * and which steps are done; this slice only loads them once, dedupes in-flight reads
 * and remembers whether the administrator already completed everything.
 *
 * A failed read stays silent, as the card did before: the section is informative and
 * must never break the agenda or the settings screen.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingChecklistService {
  private readonly api = inject(ClinicApi, { optional: true });
  private readonly store = inject(AppStore);

  private readonly state = signal<OnboardingChecklistItemDto[]>([]);
  readonly items = this.state.asReadonly();
  readonly pending = computed(() => this.state().filter((item) => !item.done).length);
  readonly isAdmin = computed(() => this.store.session()?.roles.includes('Administrador') ?? false);
  readonly visible = computed(() => this.isAdmin() && this.pending() > 0);

  private loaded = false;
  private request: Promise<void> | null = null;

  /** Loads the checklist the first time it is needed by the current session. */
  ensureLoaded(): Promise<void> {
    return this.loaded ? Promise.resolve() : this.load();
  }

  /** Re-reads it when a screen that can change the clinic data opens. */
  refresh(): Promise<void> {
    return this.load();
  }

  private load(): Promise<void> {
    const api = this.api;
    if (!this.isAdmin() || !api) return Promise.resolve();
    if (this.request) return this.request;
    this.request = this.fetch(api);
    return this.request;
  }

  private async fetch(api: ClinicApi): Promise<void> {
    try {
      this.state.set(await api.onboardingChecklist());
      this.loaded = true;
    } catch {
      this.loaded = false;
    } finally {
      this.request = null;
    }
  }
}
