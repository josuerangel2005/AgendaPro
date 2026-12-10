import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { LucidePlus } from '@lucide/angular';
import {
  SiteBlock,
  SiteHeaderContent,
  SiteNavItem,
  SiteTarget,
} from '../../../../core/clinic/site-content';
import { TextField } from '../../../../shared/ui/field';
import { moveItem } from './site-editor-model';
import { SiteTargetPicker } from './site-target-picker';

@Component({
  selector: 'app-site-header-editor',
  imports: [TextField, SiteTargetPicker, LucidePlus, CdkDropList, CdkDrag, CdkDragHandle],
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
    <ol cdkDropList (cdkDropListDropped)="onNavDrop($event)" class="flex flex-col gap-3">
      @for (item of header().navItems; track $index; let i = $index) {
        <li cdkDrag [cdkDragData]="item" class="flex flex-col gap-2 rounded-md border border-border p-3">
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
              cdkDragHandle
              class="cursor-grab rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              [attr.aria-label]="'Arrastrar para mover ' + navLabel(item, i)"
            >
              <span aria-hidden="true">⠿</span>
            </button>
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
    <p class="sr-only" role="status" aria-live="polite">{{ announcement() }}</p>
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
    <label class="flex items-center gap-2 text-sm font-medium text-foreground">
      <input type="checkbox" [checked]="header().sticky !== false" (change)="toggleSticky($event)" />
      Fijar el encabezado al hacer scroll
    </label>
    <label class="flex items-center gap-2 text-sm font-medium text-foreground">
      <input type="checkbox" [checked]="header().whatsappShortcut === true" (change)="toggleWhatsappShortcut($event)" />
      Mostrar acceso directo a WhatsApp
    </label>
  `,
})
export class SiteHeaderEditor {
  readonly header = input.required<SiteHeaderContent>();
  readonly blocks = input.required<readonly SiteBlock[]>();

  readonly headerChange = output<Partial<SiteHeaderContent>>();

  protected readonly announcement = signal('');

  protected navLabel(item: SiteNavItem, index: number): string {
    return item.label.trim() || `el enlace ${index + 1}`;
  }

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
    this.reorderNav(index, index + delta);
  }

  onNavDrop(event: CdkDragDrop<readonly SiteNavItem[]>): void {
    this.reorderNav(event.previousIndex, event.currentIndex);
  }

  private reorderNav(fromIndex: number, toIndex: number): void {
    const navItems = this.header().navItems;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= navItems.length ||
      toIndex >= navItems.length
    ) {
      return;
    }
    const item = navItems[fromIndex];
    this.headerChange.emit({ navItems: moveItem(navItems, fromIndex, toIndex) });
    this.announcement.set(
      `Se movió ${this.navLabel(item, fromIndex)} a la posición ${toIndex + 1}.`,
    );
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

  protected toggleSticky(event: Event): void {
    this.headerChange.emit({ sticky: (event.target as HTMLInputElement).checked });
  }

  protected toggleWhatsappShortcut(event: Event): void {
    this.headerChange.emit({ whatsappShortcut: (event.target as HTMLInputElement).checked });
  }
}
