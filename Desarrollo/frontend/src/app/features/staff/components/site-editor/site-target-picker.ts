import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { SiteBlock, SiteTarget } from '../../../../core/clinic/site-content';
import { SelectField, TextField } from '../../../../shared/ui/field';
import { targetLabel } from './site-editor-model';

const URL_OPTION = '__url';

@Component({
  selector: 'app-site-target-picker',
  imports: [SelectField, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <app-select-field
      [fieldId]="fieldId()"
      [label]="label()"
      [value]="selectValue()"
      [options]="options()"
      (valueChange)="onSelect($event)"
    />
    @if (isUrl()) {
      <app-text-field
        [fieldId]="fieldId() + '-url'"
        label="Dirección web"
        hint="https://, tel:, mailto: o wa.me"
        placeholder="https://…"
        [maxLength]="500"
        [value]="urlValue()"
        (valueChange)="onUrlChange($event)"
      />
    }
  `,
})
export class SiteTargetPicker {
  readonly fieldId = input.required<string>();
  readonly label = input('Destino');
  readonly target = input.required<SiteTarget>();
  readonly blocks = input.required<readonly SiteBlock[]>();

  readonly targetChange = output<SiteTarget>();

  protected readonly options = computed(() => [
    ...this.blocks().map((block) => ({ value: block.id, label: targetLabel(block) })),
    { value: URL_OPTION, label: 'Dirección web' },
  ]);

  protected readonly selectValue = computed(() => {
    const target = this.target();
    if (target.kind === 'url') {
      return URL_OPTION;
    }
    return this.blocks().some((block) => block.id === target.blockId) ? target.blockId : '';
  });

  protected readonly isUrl = computed(() => this.target().kind === 'url');

  protected readonly urlValue = computed(() => {
    const target = this.target();
    return target.kind === 'url' ? target.url : '';
  });

  protected onSelect(value: string): void {
    if (value === URL_OPTION) {
      this.targetChange.emit({ kind: 'url', url: this.urlValue() });
      return;
    }
    if (value !== '') {
      this.targetChange.emit({ kind: 'block', blockId: value });
    }
  }

  protected onUrlChange(url: string): void {
    this.targetChange.emit({ kind: 'url', url });
  }
}
