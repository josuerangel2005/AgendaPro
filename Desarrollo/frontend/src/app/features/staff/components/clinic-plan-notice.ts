import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ClinicApi } from '../../../core/api/clinic-api';
import { ClinicPlanDto } from '../../../core/api/api.types';
import { formatDate } from '../../../core/domain/dates';
import { AppStore } from '../../../core/services/app-store.service';

/**
 * RF19 (CP-RF19-04): seven days before its Pro plan expires, and until it does, the
 * clinic ADMIN sees a notice in the staff panel. The plan is fetched only for an ADMIN,
 * and a failed read never blocks the panel.
 */
@Component({
  selector: 'app-clinic-plan-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message(); as text) {
      <p
        role="status"
        class="rounded-md border border-border bg-secondary px-4 py-3 text-sm text-foreground text-pretty"
      >
        {{ text }}
      </p>
    }
  `,
})
export class ClinicPlanNotice implements OnInit {
  private readonly api = inject(ClinicApi);
  private readonly store = inject(AppStore);

  private readonly plan = signal<ClinicPlanDto | null>(null);

  protected readonly isAdmin = computed(() => {
    const session = this.store.session();
    return !!session && (session.role === 'Administrador' || session.roles.includes('Administrador'));
  });

  protected readonly message = computed(() => {
    const plan = this.plan();
    if (!plan?.expiringSoon || !plan.expiresOn) return null;
    return `Tu plan Pro vence el ${formatDate(plan.expiresOn)}. Contacta a la plataforma para renovarlo.`;
  });

  async ngOnInit(): Promise<void> {
    if (!this.isAdmin()) return;
    try {
      this.plan.set(await this.api.plan());
    } catch {
      // The notice is informative: a failed read leaves the panel untouched.
    }
  }
}
