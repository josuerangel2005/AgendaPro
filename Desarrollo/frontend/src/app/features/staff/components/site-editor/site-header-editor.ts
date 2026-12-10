import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucidePlus } from '@lucide/angular';
import { SiteBlock, SiteHeaderContent, SiteTarget } from '../../../../core/clinic/site-content';
import { TextField } from '../../../../shared/ui/field';
import { SiteTargetPicker } from './site-target-picker';

@Component({
  selector: 'app-site-header-editor',
  imports: [TextField, SiteTargetPicker, LucidePlus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div class="flex items-center justify-between gap-3">
      <h2 class="card-title">Encabezado</h2>
      <button
        type="button"
        class="inline-flex items-center gap-1 text-sm font-medium text-primary disabled:opacity-50"
        [disabled]="header().navItems.length >= 8"
        (click)="addNavItem()"
      >
        <svg lucidePlus class="size-4" aria-hidden="true"></svg>
        Agregar enlace
      </button>
    </div>
    <ol class="flex flex-col gap-3">
      @for (item of header().navItems; track $index; let i = $index) {
        <li class="flex flex-col gap-2 rounded-md border border-border p-3">
          <app-text-field
            [fieldId]="'site-nav-' + i + '-label'"
            label="Texto del enlace"
            [required]="true"
            [maxLength]="40"
            [value]="item.label"
            (valueChange)="updateNavLabel(i, $event)"
          />
          <app-site-target-picker
            [fieldId]="'site-nav-' + i + '-target'"
            label="Destino"
            [target]="item.target"
            [blocks]="blocks()"
            (targetChange)="updateNavTarget(i, $event)"
          />
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-secondary disabled:opacity-40"
              [disabled]="i === 0"
              (click)="moveNavItem(i, -1)"
            >
              Subir
            </button>
            <button
              type="button"
              class="rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-secondary disabled:opacity-40"
              [disabled]="i === header().navItems.length - 1"
              (click)="moveNavItem(i, 1)"
            >
              Bajar
            </button>
            <button
              type="button"
              class="rounded px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10"
              (click)="removeNavItem(i)"
            >
              Quitar
            </button>
          </div>
        </li>
      }
    </ol>
    <app-text-field
      fieldId="site-header-cta-label"
      label="Texto del botón principal"
      [required]="true"
      [maxLength]="40"
      [value]="header().ctaLabel"
      (valueChange)="updateCtaLabel($event)"
    />
    <app-site-target-picker
      fieldId="site-header-cta-target"
      label="Destino del botón principal"
      [target]="header().ctaTarget"
      [blocks]="blocks()"
      (targetChange)="updateCtaTarget($event)"
    />
  `,
})
export class SiteHeaderEditor {
  readonly header = input.required<SiteHeaderContent>();
  readonly blocks = input.required<readonly SiteBlock[]>();

  readonly headerChange = output<Partial<SiteHeaderContent>>();

  protected addNavItem(): void {
    const header = this.header();
    if (header.navItems.length >= 8) {
      return;
    }
    const first = this.blocks()[0];
    const target: SiteTarget = first
      ? { kind: 'block', blockId: first.id }
      : { kind: 'url', url: '' };
    this.headerChange.emit({ navItems: [...header.navItems, { label: '', target }] });
  }

  protected updateNavLabel(index: number, label: string): void {
    const header = this.header();
    this.headerChange.emit({
      navItems: header.navItems.map((item, itemIndex) => (itemIndex === index ? { ...item, label } : item)),
    });
  }

  protected updateNavTarget(index: number, target: SiteTarget): void {
    const header = this.header();
    this.headerChange.emit({
      navItems: header.navItems.map((item, itemIndex) => (itemIndex === index ? { ...item, target } : item)),
    });
  }

  protected moveNavItem(index: number, delta: number): void {
    const header = this.header();
    const target = index + delta;
    if (target < 0 || target >= header.navItems.length) {
      return;
    }
    const navItems = [...header.navItems];
    const [item] = navItems.splice(index, 1);
    navItems.splice(target, 0, item);
    this.headerChange.emit({ navItems });
  }

  protected removeNavItem(index: number): void {
    const header = this.header();
    this.headerChange.emit({
      navItems: header.navItems.filter((_, itemIndex) => itemIndex !== index),
    });
  }

  protected updateCtaLabel(ctaLabel: string): void {
    this.headerChange.emit({ ctaLabel });
  }

  protected updateCtaTarget(ctaTarget: SiteTarget): void {
    this.headerChange.emit({ ctaTarget });
  }
}
