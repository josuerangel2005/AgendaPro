import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { HighlightSegment, highlightTitle } from '../../../core/clinic/site-content';

/**
 * Renders a plain title applying the editor's highlight syntax (S6): text between single
 * asterisks prints in the brand color and the asterisks disappear. It never uses HTML, only
 * interpolation of the segments `highlightTitle` returns.
 */
@Component({
  selector: 'app-highlighted-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (segment of segments(); track $index) {
      @if (segment.highlighted) {
        <span class="text-primary">{{ segment.text }}</span>
      } @else {
        {{ segment.text }}
      }
    }
  `,
})
export class HighlightedText {
  readonly text = input.required<string>();

  protected readonly segments = computed<HighlightSegment[]>(() => highlightTitle(this.text()));
}
