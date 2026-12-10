import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucidePlus, LucideTrash2 } from '@lucide/angular';
import {
  BookingData,
  ContactData,
  CtaData,
  FaqData,
  GalleryData,
  HeroData,
  HoursLocationData,
  ImageTextData,
  QuickInfoData,
  ServicesData,
  SiteBlock,
  SiteButton,
  SiteImage,
  TeamData,
  TestimonialItem,
  TestimonialsData,
  TextData,
} from '../../../../core/clinic/site-content';
import { SelectField, TextareaField, TextField } from '../../../../shared/ui/field';
import { SiteButtonEditor } from './site-button-editor';
import { SiteImageField } from './site-image-field';

export interface SiteImageUpload {
  key: string;
  file: File;
}

@Component({
  selector: 'app-site-block-form',
  imports: [
    TextField,
    TextareaField,
    SelectField,
    SiteImageField,
    SiteButtonEditor,
    LucidePlus,
    LucideTrash2,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @switch (block().type) {
      @case ('hero') {
        @if (hero(); as data) {
          <app-text-field
            fieldId="site-block-eyebrow"
            label="Frase corta superior"
            [maxLength]="60"
            [value]="data.eyebrow ?? ''"
            (valueChange)="updateData({ eyebrow: $event })"
          />
          <app-text-field
            fieldId="site-block-title"
            label="Título"
            hint="Escribe *entre asteriscos* la parte que quieres resaltar en color."
            [required]="true"
            [maxLength]="80"
            [value]="data.title"
            (valueChange)="updateData({ title: $event })"
          />
          <app-textarea-field
            fieldId="site-block-subtitle"
            label="Subtítulo"
            [maxLength]="200"
            [value]="data.subtitle"
            (valueChange)="updateData({ subtitle: $event })"
          />
          <app-site-image-field
            fieldId="site-block-image"
            label="Imagen principal"
            [image]="data.image"
            [uploading]="uploadingImage()"
            (file)="emitImage('image', $event)"
            (imageChange)="onImageChange('image', $event)"
          />
          <app-site-button-editor
            fieldId="site-block-primary"
            label="Botón principal"
            [button]="data.primaryButton"
            [blocks]="blocks()"
            (buttonChange)="updateData({ primaryButton: $event })"
          />
          @if (data.secondaryButton; as secondary) {
            <div class="flex flex-col gap-3 rounded-md border border-border p-3">
              <app-site-button-editor
                fieldId="site-block-secondary"
                label="Botón secundario"
                [button]="secondary"
                [blocks]="blocks()"
                (buttonChange)="updateData({ secondaryButton: $event })"
              />
              <button type="button" class="self-start text-sm font-medium text-destructive" (click)="updateData({ secondaryButton: null })">
                Quitar botón secundario
              </button>
            </div>
          } @else {
            <button type="button" class="self-start text-sm font-medium text-primary" (click)="updateData({ secondaryButton: defaultButton() })">
              Agregar botón secundario
            </button>
          }
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showOpenBadge" (change)="updateData({ showOpenBadge: checked($event) })" />
            Mostrar el estado «Abierto ahora»
          </label>
        }
      }
      @case ('quickInfo') {
        @if (quickInfo(); as data) {
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showHours" (change)="updateData({ showHours: checked($event) })" />
            Mostrar el horario de hoy
          </label>
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showPhone" (change)="updateData({ showPhone: checked($event) })" />
            Mostrar el WhatsApp
          </label>
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showAddress" (change)="updateData({ showAddress: checked($event) })" />
            Mostrar la dirección
          </label>
        }
      }
      @case ('booking') {
        @if (booking(); as data) {
          <app-text-field
            fieldId="site-block-title"
            label="Título"
            [required]="true"
            [maxLength]="120"
            [value]="data.title"
            (valueChange)="updateData({ title: $event })"
          />
          <app-textarea-field
            fieldId="site-block-subtitle"
            label="Subtítulo"
            [maxLength]="2000"
            [value]="data.subtitle"
            (valueChange)="updateData({ subtitle: $event })"
          />
        }
      }
      @case ('services') {
        @if (services(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [required]="true" [maxLength]="120" [value]="data.title" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-subtitle" label="Subtítulo" [maxLength]="2000" [value]="data.subtitle" (valueChange)="updateData({ subtitle: $event })" />
        }
      }
      @case ('team') {
        @if (team(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [required]="true" [maxLength]="120" [value]="data.title" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-subtitle" label="Subtítulo" [maxLength]="2000" [value]="data.subtitle" (valueChange)="updateData({ subtitle: $event })" />
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showSpecialty !== false" (change)="updateData({ showSpecialty: checked($event) })" />
            Mostrar especialidad
          </label>
        }
      }
      @case ('hoursLocation') {
        @if (hoursLocation(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [required]="true" [maxLength]="120" [value]="data.title" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-subtitle" label="Subtítulo" [maxLength]="2000" [value]="data.subtitle" (valueChange)="updateData({ subtitle: $event })" />
          <app-site-image-field
            fieldId="site-block-image"
            label="Imagen"
            [image]="data.image"
            [uploading]="uploadingImage()"
            (file)="emitImage('image', $event)"
            (imageChange)="onImageChange('image', $event)"
          />
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showMapsButtons !== false" (change)="updateData({ showMapsButtons: checked($event) })" />
            Abrir en Google Maps y Waze
          </label>
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showCallButton !== false" (change)="updateData({ showCallButton: checked($event) })" />
            Llamar a la clínica
          </label>
        }
      }
      @case ('contact') {
        @if (contact(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [required]="true" [maxLength]="120" [value]="data.title" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-subtitle" label="Subtítulo" [maxLength]="2000" [value]="data.subtitle" (valueChange)="updateData({ subtitle: $event })" />
          <label class="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" [checked]="data.showMessageForm !== false" (change)="updateData({ showMessageForm: checked($event) })" />
            Mostrar formulario de mensaje
          </label>
        }
      }
      @case ('text') {
        @if (text(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [maxLength]="120" [value]="data.title ?? ''" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-body" label="Texto" hint="Una línea en blanco separa cada párrafo." [maxLength]="2000" [value]="data.body" (valueChange)="updateData({ body: $event })" />
        }
      }
      @case ('imageText') {
        @if (imageText(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [required]="true" [maxLength]="120" [value]="data.title" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-body" label="Texto" [maxLength]="2000" [value]="data.body" (valueChange)="updateData({ body: $event })" />
          <app-site-image-field
            fieldId="site-block-image"
            label="Imagen"
            [image]="data.image"
            [uploading]="uploadingImage()"
            (file)="emitImage('image', $event)"
            (imageChange)="onImageChange('image', $event)"
          />
          <app-select-field
            fieldId="site-block-image-side"
            label="Posición de la imagen"
            [value]="data.imageSide"
            [options]="imageSideOptions"
            (valueChange)="updateData({ imageSide: $event })"
          />
          @if (data.button; as button) {
            <div class="flex flex-col gap-3 rounded-md border border-border p-3">
              <app-site-button-editor
                fieldId="site-block-image-button"
                label="Botón"
                [button]="button"
                [blocks]="blocks()"
                (buttonChange)="updateData({ button: $event })"
              />
              <button type="button" class="self-start text-sm font-medium text-destructive" (click)="updateData({ button: null })">
                Quitar botón
              </button>
            </div>
          } @else {
            <button type="button" class="self-start text-sm font-medium text-primary" (click)="updateData({ button: defaultButton() })">
              Agregar botón
            </button>
          }
        }
      }
      @case ('gallery') {
        @if (gallery(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [maxLength]="120" [value]="data.title ?? ''" (valueChange)="updateData({ title: $event })" />
          <div class="flex flex-col gap-4">
            @for (image of data.images; track $index; let i = $index) {
              <div class="flex flex-col gap-2 rounded-md border border-border p-3">
                <div class="flex items-center justify-between gap-3">
                  <span class="text-sm font-semibold text-foreground">Imagen {{ i + 1 }}</span>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 text-sm font-medium text-destructive disabled:opacity-50"
                    [disabled]="data.images.length <= 1"
                    (click)="removeGalleryImage(i)"
                  >
                    <svg lucideTrash2 class="size-4" aria-hidden="true"></svg>
                    Quitar
                  </button>
                </div>
                <app-site-image-field
                  [fieldId]="'site-block-gallery-' + i"
                  label="Imagen"
                  [image]="image"
                  [uploading]="uploadingImage()"
                  (file)="emitImage('gallery-' + i, $event)"
                  (imageChange)="onImageChange('gallery-' + i, $event)"
                />
              </div>
            }
            <button
              type="button"
              class="inline-flex items-center gap-1 self-start text-sm font-medium text-primary disabled:opacity-50"
              [disabled]="data.images.length >= 12"
              (click)="addGalleryImage()"
            >
              <svg lucidePlus class="size-4" aria-hidden="true"></svg>
              Agregar imagen
            </button>
          </div>
        }
      }
      @case ('faq') {
        @if (faq(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [maxLength]="120" [value]="data.title ?? ''" (valueChange)="updateData({ title: $event })" />
          <div class="flex flex-col gap-4">
            @for (item of data.items; track $index; let i = $index) {
              <div class="flex flex-col gap-3 rounded-md border border-border p-3">
                <div class="flex items-center justify-between gap-3">
                  <span class="text-sm font-semibold text-foreground">Pregunta {{ i + 1 }}</span>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 text-sm font-medium text-destructive disabled:opacity-50"
                    [disabled]="data.items.length <= 1"
                    (click)="removeFaqItem(i)"
                  >
                    <svg lucideTrash2 class="size-4" aria-hidden="true"></svg>
                    Quitar
                  </button>
                </div>
                <app-text-field
                  [fieldId]="'site-block-faq-question-' + i"
                  label="Pregunta"
                  [required]="true"
                  [maxLength]="200"
                  [value]="item.question"
                  (valueChange)="updateFaqItem(i, { question: $event })"
                />
                <app-textarea-field
                  [fieldId]="'site-block-faq-answer-' + i"
                  label="Respuesta"
                  [required]="true"
                  [maxLength]="2000"
                  [value]="item.answer"
                  (valueChange)="updateFaqItem(i, { answer: $event })"
                />
              </div>
            }
            <button
              type="button"
              class="inline-flex items-center gap-1 self-start text-sm font-medium text-primary disabled:opacity-50"
              [disabled]="data.items.length >= 20"
              (click)="addFaqItem()"
            >
              <svg lucidePlus class="size-4" aria-hidden="true"></svg>
              Agregar pregunta
            </button>
          </div>
        }
      }
      @case ('cta') {
        @if (cta(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [required]="true" [maxLength]="120" [value]="data.title" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-body" label="Texto" [maxLength]="2000" [value]="data.body ?? ''" (valueChange)="updateData({ body: $event })" />
          <app-site-button-editor
            fieldId="site-block-cta-button"
            label="Botón"
            [button]="data.button"
            [blocks]="blocks()"
            (buttonChange)="updateData({ button: $event })"
          />
        }
      }
      @case ('testimonials') {
        @if (testimonials(); as data) {
          <app-text-field fieldId="site-block-title" label="Título" [required]="true" [maxLength]="120" [value]="data.title" (valueChange)="updateData({ title: $event })" />
          <app-textarea-field fieldId="site-block-subtitle" label="Subtítulo" [maxLength]="200" [value]="data.subtitle ?? ''" (valueChange)="updateData({ subtitle: $event })" />
          <div class="flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-foreground">Testimonios</h3>
              <span class="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{{ data.items.length }}/12</span>
            </div>
            <ol class="flex flex-col gap-3">
              @for (item of data.items; track $index; let i = $index) {
                <li class="flex flex-col gap-2 rounded-md border border-border p-3">
                  <div class="flex items-center justify-between gap-2">
                    <h4 class="text-sm font-medium text-foreground">Testimonio {{ i + 1 }}</h4>
                    <div class="flex items-center gap-2">
                      <button type="button" class="text-sm font-medium text-primary disabled:opacity-40" [disabled]="i === 0" (click)="moveTestimonialItem(i, -1)">Subir</button>
                      <button type="button" class="text-sm font-medium text-primary disabled:opacity-40" [disabled]="i === data.items.length - 1" (click)="moveTestimonialItem(i, 1)">Bajar</button>
                      <button type="button" class="text-sm font-medium text-destructive disabled:opacity-40" [disabled]="data.items.length <= 1" (click)="removeTestimonialItem(i)">Eliminar</button>
                    </div>
                  </div>
                  <app-textarea-field
                    [fieldId]="'site-testimonial-' + i + '-quote'"
                    label="Opinión"
                    [required]="true"
                    [maxLength]="300"
                    [rows]="3"
                    [value]="item.quote"
                    (valueChange)="updateTestimonialItem(i, { quote: $event })"
                  />
                  <app-text-field
                    [fieldId]="'site-testimonial-' + i + '-author'"
                    label="Autor"
                    [required]="true"
                    [maxLength]="80"
                    [value]="item.author"
                    (valueChange)="updateTestimonialItem(i, { author: $event })"
                  />
                </li>
              }
            </ol>
            <button
              type="button"
              class="inline-flex items-center gap-2 self-start text-sm font-medium text-primary disabled:opacity-40"
              [disabled]="data.items.length >= 12"
              (click)="addTestimonialItem()"
            >
              <svg lucidePlus class="size-4" aria-hidden="true"></svg>
              Agregar testimonio
            </button>
          </div>
        }
      }
    }
  `,
})
export class SiteBlockForm {
  readonly block = input.required<SiteBlock>();
  readonly blocks = input.required<readonly SiteBlock[]>();
  readonly uploadingImage = input(false);

  readonly blockChange = output<SiteBlock>();
  readonly imageUpload = output<SiteImageUpload>();

  protected readonly imageSideOptions = [
    { value: 'left', label: 'Izquierda' },
    { value: 'right', label: 'Derecha' },
  ];

  protected readonly hero = computed<HeroData | null>(() =>
    this.block().type === 'hero' ? (this.block().data as HeroData) : null,
  );
  protected readonly quickInfo = computed<QuickInfoData | null>(() =>
    this.block().type === 'quickInfo' ? (this.block().data as QuickInfoData) : null,
  );
  protected readonly booking = computed<BookingData | null>(() =>
    this.block().type === 'booking' ? (this.block().data as BookingData) : null,
  );
  protected readonly services = computed<ServicesData | null>(() =>
    this.block().type === 'services' ? (this.block().data as ServicesData) : null,
  );
  protected readonly team = computed<TeamData | null>(() =>
    this.block().type === 'team' ? (this.block().data as TeamData) : null,
  );
  protected readonly hoursLocation = computed<HoursLocationData | null>(() =>
    this.block().type === 'hoursLocation' ? (this.block().data as HoursLocationData) : null,
  );
  protected readonly contact = computed<ContactData | null>(() =>
    this.block().type === 'contact' ? (this.block().data as ContactData) : null,
  );
  protected readonly text = computed<TextData | null>(() =>
    this.block().type === 'text' ? (this.block().data as TextData) : null,
  );
  protected readonly imageText = computed<ImageTextData | null>(() =>
    this.block().type === 'imageText' ? (this.block().data as ImageTextData) : null,
  );
  protected readonly gallery = computed<GalleryData | null>(() =>
    this.block().type === 'gallery' ? (this.block().data as GalleryData) : null,
  );
  protected readonly faq = computed<FaqData | null>(() =>
    this.block().type === 'faq' ? (this.block().data as FaqData) : null,
  );
  protected readonly cta = computed<CtaData | null>(() =>
    this.block().type === 'cta' ? (this.block().data as CtaData) : null,
  );
  protected readonly testimonials = computed<TestimonialsData | null>(() =>
    this.block().type === 'testimonials' ? (this.block().data as TestimonialsData) : null,
  );

  protected updateData(patch: Record<string, unknown>): void {
    this.blockChange.emit({
      ...this.block(),
      data: { ...this.block().data, ...patch },
    } as SiteBlock);
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected defaultButton(): SiteButton {
    const first = this.blocks()[0];
    return first
      ? { label: 'Agendar cita', target: { kind: 'block', blockId: first.id } }
      : { label: 'Agendar cita', target: { kind: 'url', url: '' } };
  }

  protected emitImage(key: string, file: File): void {
    this.imageUpload.emit({ key, file });
  }

  protected onImageChange(key: string, image: SiteImage): void {
    if (key === 'image') {
      this.updateData({ image });
      return;
    }
    const data = this.gallery();
    if (!data) {
      return;
    }
    const index = Number(key.replace('gallery-', ''));
    this.updateData({
      images: data.images.map((item, itemIndex) => (itemIndex === index ? image : item)),
    });
  }

  protected addGalleryImage(): void {
    const data = this.gallery();
    if (!data || data.images.length >= 12) {
      return;
    }
    this.updateData({ images: [...data.images, { url: 'asset:clinica', alt: '' }] });
  }

  protected removeGalleryImage(index: number): void {
    const data = this.gallery();
    if (!data || data.images.length <= 1) {
      return;
    }
    this.updateData({ images: data.images.filter((_, itemIndex) => itemIndex !== index) });
  }

  protected addFaqItem(): void {
    const data = this.faq();
    if (!data || data.items.length >= 20) {
      return;
    }
    this.updateData({ items: [...data.items, { question: '', answer: '' }] });
  }

  protected updateFaqItem(index: number, patch: { question?: string; answer?: string }): void {
    const data = this.faq();
    if (!data) {
      return;
    }
    this.updateData({
      items: data.items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    });
  }

  protected removeFaqItem(index: number): void {
    const data = this.faq();
    if (!data || data.items.length <= 1) {
      return;
    }
    this.updateData({ items: data.items.filter((_, itemIndex) => itemIndex !== index) });
  }

  protected addTestimonialItem(): void {
    const data = this.testimonials();
    if (!data || data.items.length >= 12) {
      return;
    }
    const item: TestimonialItem = { quote: '', author: '' };
    this.updateData({ items: [...data.items, item] });
  }

  protected updateTestimonialItem(index: number, patch: Partial<TestimonialItem>): void {
    const data = this.testimonials();
    if (!data) {
      return;
    }
    this.updateData({
      items: data.items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    });
  }

  protected moveTestimonialItem(index: number, delta: number): void {
    const data = this.testimonials();
    if (!data) {
      return;
    }
    const target = index + delta;
    if (target < 0 || target >= data.items.length) {
      return;
    }
    const items = [...data.items];
    const [moved] = items.splice(index, 1);
    items.splice(target, 0, moved);
    this.updateData({ items });
  }

  protected removeTestimonialItem(index: number): void {
    const data = this.testimonials();
    if (!data || data.items.length <= 1) {
      return;
    }
    this.updateData({ items: data.items.filter((_, itemIndex) => itemIndex !== index) });
  }
}
