import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideMapPin, LucideMessageCircle, LucidePhone, LucideSend } from '@lucide/angular';
import { ContactData, SiteBlock, fillClinic } from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** Contact block (S3): the clinic channels and a WhatsApp message with the visitor's words. */
@Component({
  selector: 'app-contact-block',
  imports: [
    ReactiveFormsModule,
    HighlightedText,
    LucideMapPin,
    LucideMessageCircle,
    LucidePhone,
    LucideSend,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [id]="block().anchor"
      class="public-container scroll-mt-24 pb-24"
      [attr.aria-labelledby]="block().anchor + '-title'"
    >
      <div class="grid gap-10 rounded-xl bg-brand-deep p-6 text-white @min-[40rem]:p-10 @min-[64rem]:grid-cols-2">
        <div class="flex flex-col gap-6">
          <div class="flex flex-col gap-2">
            <p class="text-xs font-semibold uppercase tracking-widest text-white/60">Contacto</p>
            <h2
              [id]="block().anchor + '-title'"
              class="text-3xl font-semibold tracking-tight text-balance text-white @min-[40rem]:text-4xl"
            >
              <app-highlighted-text [text]="text(data().title)" />
            </h2>
            <p class="leading-relaxed text-white/70">{{ text(data().subtitle) }}</p>
          </div>
          <ul class="flex flex-col gap-4 text-sm">
            @if (whatsappUrl()) {
              <li>
                <a
                  [href]="whatsappUrl()"
                  target="_blank"
                  rel="noopener"
                  class="flex items-center gap-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span class="flex size-10 items-center justify-center rounded-full bg-white/10">
                    <svg lucideMessageCircle class="size-5" aria-hidden="true"></svg>
                  </span>
                  WhatsApp {{ whatsappNumber() }}
                </a>
              </li>
            }
            @if (telUrl()) {
              <li>
                <a
                  [href]="telUrl()"
                  class="flex items-center gap-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span class="flex size-10 items-center justify-center rounded-full bg-white/10">
                    <svg lucidePhone class="size-5" aria-hidden="true"></svg>
                  </span>
                  Llamar a la clínica
                </a>
              </li>
            }
            <li class="flex items-center gap-3">
              <span class="flex size-10 items-center justify-center rounded-full bg-white/10">
                <svg lucideMapPin class="size-5" aria-hidden="true"></svg>
              </span>
              {{ address() }}
            </li>
          </ul>
        </div>

        @if (data().showMessageForm ?? true) {
          <form
            class="flex flex-col gap-4 rounded-xl bg-background p-6 text-foreground"
            [formGroup]="contactForm"
            (ngSubmit)="sendMessage()"
            novalidate
          >
          <div class="flex flex-col gap-1.5">
            <label for="contact-name" class="text-sm font-medium text-foreground">Nombre</label>
            <input
              id="contact-name"
              type="text"
              formControlName="name"
              autocomplete="name"
              class="w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground outline-none transition-colors placeholder:text-placeholder-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
            />
            @if (contactSubmitted() && contactForm.controls.name.invalid) {
              <p class="text-xs text-destructive">Escribe tu nombre (mínimo 2 caracteres).</p>
            }
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="contact-message" class="text-sm font-medium text-foreground">Mensaje</label>
            <textarea
              id="contact-message"
              rows="4"
              formControlName="message"
              class="w-full resize-none rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground outline-none transition-colors placeholder:text-placeholder-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Ej: ¿La valoración de brackets tiene costo?"
            ></textarea>
            @if (contactSubmitted() && contactForm.controls.message.invalid) {
              <p class="text-xs text-destructive">Cuéntanos un poco más (mínimo 10 caracteres).</p>
            }
          </div>
          <button
            type="submit"
            class="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Enviar por WhatsApp <svg lucideSend class="size-4" aria-hidden="true"></svg>
          </button>
        </form>
        }
      </div>
    </section>
  `,
})
export class ContactBlock {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();
  readonly address = input.required<string>();
  readonly whatsappNumber = input.required<string>();
  readonly whatsappUrl = input.required<string>();
  readonly telUrl = input.required<string>();

  readonly data = computed(() => this.block().data as ContactData);

  readonly contactSubmitted = signal(false);
  readonly contactForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)],
    }),
    message: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(10)],
    }),
  });

  private readonly whatsappDigits = computed(() => this.whatsappNumber().replace(/\D/g, ''));

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }

  protected sendMessage(): void {
    this.contactSubmitted.set(true);
    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      return;
    }
    const digits = this.whatsappDigits();
    if (!digits) return;
    const { name, message } = this.contactForm.getRawValue();
    const text = `Hola, soy ${name.trim()}. ${message.trim()}`;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
}
