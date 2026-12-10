import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideCircleAlert, LucideImage, LucideUpload } from '@lucide/angular';
import { resolveImageUrl, SiteImage } from '../../../../core/clinic/site-content';
import { TextField } from '../../../../shared/ui/field';

@Component({
  selector: 'app-site-image-field',
  imports: [TextField, LucideCircleAlert, LucideImage, LucideUpload],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div class="flex flex-col gap-2">
      <span class="text-sm font-medium text-foreground">{{ label() }}</span>
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div class="relative aspect-[4/3] w-full max-w-56 overflow-hidden rounded-md border border-input bg-muted">
          @if (previewUrl()) {
            <img [src]="previewUrl()" alt="" class="size-full object-cover" />
          } @else {
            <div class="flex size-full items-center justify-center text-muted-foreground">
              <svg lucideImage class="size-8" aria-hidden="true"></svg>
            </div>
          }
        </div>
        <div class="flex min-w-0 flex-col gap-2">
          <p class="truncate text-sm font-medium text-foreground">
            @if (fileName()) {
              {{ fileName() }}
            } @else {
              Sin imagen
            }
          </p>
          <p class="text-xs text-muted-foreground">JPG, PNG o WebP · máx. 5 MB</p>
          <div class="flex flex-wrap items-center gap-2">
            <label
              class="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-secondary px-3 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80 focus-within:ring-2 focus-within:ring-ring"
            >
              <svg lucideUpload class="size-4" aria-hidden="true"></svg>
              <span>Cambiar</span>
              <input
                [id]="fieldId() + '-file'"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="sr-only"
                (change)="onFile($event)"
              />
            </label>
            @if (previewUrl()) {
              <button
                type="button"
                class="inline-flex min-h-10 items-center justify-center rounded-md px-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
                (click)="clearImage()"
              >
                Quitar
              </button>
            }
          </div>
          @if (uploading()) {
            <p role="status" aria-live="polite" class="text-xs font-medium text-muted-foreground">Subiendo la imagen…</p>
          }
          @if (error(); as message) {
            <p role="alert" class="flex items-start gap-2 text-sm font-medium text-destructive">
              <svg lucideCircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true"></svg>
              <span>{{ message }}</span>
            </p>
          }
        </div>
      </div>
    </div>
    <app-text-field
      [fieldId]="fieldId() + '-alt'"
      label="Texto alternativo"
      hint="Describe la imagen para quienes usan lectores de pantalla."
      [maxLength]="200"
      [value]="image().alt"
      (valueChange)="onAltChange($event)"
    />
  `,
})
export class SiteImageField {
  readonly fieldId = input.required<string>();
  readonly label = input('Imagen');
  readonly image = input.required<SiteImage>();
  readonly uploading = input(false);
  readonly error = input<string | null>(null);

  readonly imageChange = output<SiteImage>();
  readonly file = output<File>();

  protected readonly previewUrl = computed(() => {
    const url = this.image().url;
    return url === '' ? '' : resolveImageUrl(url);
  });

  protected readonly fileName = computed(() => {
    const url = this.image().url;
    if (url === '') {
      return '';
    }
    const segment = url.split('/').pop() ?? '';
    return segment.split('?')[0];
  });

  protected onFile(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const selected = inputElement.files?.[0];
    if (selected) {
      this.file.emit(selected);
    }
    inputElement.value = '';
  }

  protected clearImage(): void {
    this.imageChange.emit({ ...this.image(), url: '' });
  }

  protected onAltChange(alt: string): void {
    this.imageChange.emit({ ...this.image(), alt });
  }
}
