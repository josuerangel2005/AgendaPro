import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SiteBlock, SiteButton } from '../../../../core/clinic/site-content';
import { TextField } from '../../../../shared/ui/field';
import { SiteTargetPicker } from './site-target-picker';

@Component({
  selector: 'app-site-button-editor',
  imports: [TextField, SiteTargetPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <app-text-field
      [fieldId]="fieldId() + '-label'"
      [label]="label() + ' · texto'"
      [maxLength]="40"
      [required]="true"
      [value]="button().label"
      (valueChange)="onLabel($event)"
    />
    <app-site-target-picker
      [fieldId]="fieldId() + '-target'"
      [label]="label() + ' · destino'"
      [target]="button().target"
      [blocks]="blocks()"
      (targetChange)="onTarget($event)"
    />
  `,
})
export class SiteButtonEditor {
  readonly fieldId = input.required<string>();
  readonly label = input('Botón');
  readonly button = input.required<SiteButton>();
  readonly blocks = input.required<readonly SiteBlock[]>();

  readonly buttonChange = output<SiteButton>();

  protected onLabel(label: string): void {
    this.buttonChange.emit({ ...this.button(), label });
  }

  protected onTarget(target: SiteButton['target']): void {
    this.buttonChange.emit({ ...this.button(), target });
  }
}
