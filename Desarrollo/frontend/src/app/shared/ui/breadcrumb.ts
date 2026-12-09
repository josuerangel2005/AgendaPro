import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Icon } from './icon';

@Component({
  imports: [Icon],
  selector: 'app-breadcrumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav aria-label="Ruta de navegación" class="mb-1">
      <ol class="flex items-center gap-1 text-xs text-ink/70">
        <li>Panel</li>
        <li aria-hidden="true"><app-icon name="chevron-right" class="size-3" /></li>
        <li class="font-medium text-ink" aria-current="page">{{ area() }}</li>
      </ol>
    </nav>
  `,
})
export class Breadcrumb {
  readonly area = input.required<string>();
}
