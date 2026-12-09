# Carrusel de la portada y fotos en Configuración → Marca

**Alcance:** la portada de cada clínica y la pestaña «Marca» de la configuración de la clínica.
**Origen:** petición del equipo del 4/12/2026, registrada en
`odd/tasks/carrusel-portada-clinica.md` (S1-S7).
**Rama:** `reestructuracion-pagina-inicio`.

## 1. Datos

Tabla `imagenes_clinica` (`V33__clinic_gallery.sql`):

| Columna | Tipo | Regla |
| --- | --- | --- |
| `id_imagen` | BIGSERIAL | PK |
| `id_clinica` | BIGINT | FK a `clinicas`, `ON DELETE RESTRICT` |
| `url` | VARCHAR(500) | URL segura de Cloudinary |
| `public_id` | VARCHAR(255) | id del asset, para poder rastrearlo |
| `texto_alternativo` | VARCHAR(160) | descripción que escribe la auxiliar; opcional |
| `orden` | INTEGER | posición en el carrusel; `>= 0` |
| `activa` | BOOLEAN | quitar una foto la desactiva, nunca la borra |
| `creado_en`, `actualizado_en` | TIMESTAMPTZ | auditoría |

La tabla lleva `id_clinica`, así que tiene **Row Level Security habilitada y forzada** con la
misma política que las demás tablas de clínica (CP-RF14-15). Nada se borra físicamente: la regla
7 del prompt de backend se respeta y el asset de Cloudinary no se destruye.

## 2. Endpoints

| Método y ruta | Cuerpo | Respuesta |
| --- | --- | --- |
| `GET /api/v1/clinic/settings/gallery` | — | `[{id, url, alt, position}]` |
| `POST /api/v1/clinic/settings/gallery` | multipart `image`, `alt` opcional | 201 con la foto |
| `PATCH /api/v1/clinic/settings/gallery/{id}` | `{alt}` | 200 con la foto |
| `PUT /api/v1/clinic/settings/gallery/order` | `{ids:[...]}` | 200 con la galería ordenada |
| `DELETE /api/v1/clinic/settings/gallery/{id}` | — | 204 |

Solo `AUXILIAR` (la ruta cae bajo `/api/v1/clinic/**`). Reglas: hasta 8 fotos activas, 5 MiB,
JPG/PNG/WebP detectados por magic bytes (no por el nombre), descripción de 160 caracteres. Los
errores usan el contrato existente (`DomainException` + `ProblemDetailAdvice`):
`INVALID_CLINIC_GALLERY_IMAGE`, `CLINIC_GALLERY_IMAGE_TOO_LARGE`, `CLINIC_GALLERY_LIMIT_REACHED`,
`CLINIC_GALLERY_IMAGE_NOT_FOUND`, `INVALID_CLINIC_GALLERY_ALT`, `INVALID_CLINIC_GALLERY_ORDER` y
`CLINIC_GALLERY_UPLOAD_FAILED`.

`GET /api/v1/public/clinic` y `GET /api/v1/clinic/settings` ganan `gallery`, ya ordenada. Es
aditivo: ningún caso existente cambia.

## 3. Configuración → Marca

Dentro de la pestaña «Marca», debajo del logo, el logo oscuro y el favicon: rejilla de fotos con
miniatura, botón de quitar, campo de descripción (se guarda al salir del campo) y botones de
mover antes/después (44 px, no solo arrastrar). La tarjeta de subida desaparece al llegar a 8 y
la galería vacía explica que la portada usará el logo. La galería **no viaja en el `PUT`
`/settings`**: tiene sus propios endpoints, como el logo, así que el guardado único del formulario
no la toca.

## 4. Portada

Orden: portada con carrusel, reserva, «Nuestro equipo», pie. «¿Cómo funciona?» sale de la página.

- **Portada** (`landing-page.ts`): un panel redondeado con el color profundo de la clínica, separado
  del encabezado y casi a todo el ancho del viewport: solo lo separan unos márgenes cortos
  (`px-2`, `sm:px-3`, `lg:px-4`), sin el tope del contenedor. Su proporción es ancha y baja
  (`xl:min-h-[clamp(23rem,30vw,34rem)]`, ≈3.3:1) como en la referencia. Hasta 1279 px se parte en
  dos: a la izquierda el nombre de la clínica en una píldora con icono de destellos, el título
  «Agenda tu cita en {clínica}» con la segunda línea en el tono claro, el párrafo de apoyo y tres
  beneficios con icono (proceso rápido, confirmación por WhatsApp, atención de calidad); a la
  derecha el carrusel, que ocupa toda esa mitad con las esquinas redondeadas del panel. Desde
  1280 px la foto pasa a sangre completa detrás del texto, que ocupa el 44 % del ancho, y el teal
  del panel se disuelve en ella con un corte diagonal suave
  (`linear-gradient(76deg, var(--brand-deep) 44%, transparent 57%)`), de modo que la promesa queda
  siempre sobre color sólido y la imagen abre desde el centro. En pantallas angostas se apilan:
  texto arriba y fotos debajo. Los beneficios van en una sola fila con divisores finos cuando el
  ancho lo permite. Los tonos profundo, suave y claro se derivan del color primario de cada
  clínica, así que otra clínica ve su propia paleta.
- **Carrusel** (`clinic-gallery.ts`): en la mitad derecha de la portada cubre ese panel con
  `object-cover`. En móvil usa `4/3` y desde 640 `16/9`; en escritorio llena el alto del panel, y
  desde 1280 px ocupa el panel entero (`inset-0`, alto mínimo de `clamp(23rem, 30vw, 34rem)`), de modo que el zoom del
  navegador o una pantalla baja no lo conviertan en una pared. Avanza solo cada 6 s y la fila de
  fotos se desliza 700 ms hacia el lado del cambio, para
  que se vea una foto dar paso a la siguiente. La fila lleva una copia de la última antes de la
  primera y una copia de la primera después de la última: al llegar al final sigue avanzando hacia
  la derecha, la copia entra y se cambia por la foto real sin transición, sin salto hacia atrás (y
  lo mismo al ir hacia la izquierda). Con `prefers-reduced-motion` no hay avance automático ni
  deslizamiento, y el control de pausa no se muestra. Flechas de 44 px, flechas del teclado y
  swipe. Primera imagen con `fetchpriority`, el resto bajo demanda; las URLs de Cloudinary se
  transforman a `f_auto,q_auto,w_1600`. Las flechas van una a cada lado, centradas verticalmente,
  circulares y con el color primario de la clínica; en la portada a sangre (desde 1280 px) no se
  pintan, porque el texto y el degradado las taparían, y quedan el teclado, el swipe y la pausa. El
  avance se detiene mientras el puntero está
  sobre el carrusel, mientras el foco del teclado sigue dentro de él y mientras la pestaña está
  oculta. Un botón de pausa de 44 px, siempre visible en la esquina inferior derecha, alterna entre
  «Pausar el carrusel» y «Reanudar el carrusel»; al reanudar, el intervalo vuelve a empezar. Abajo
  al centro, unos puntos sin números ni cifras indican cuántas fotos hay y en cuál va, son
  decorativos (`aria-hidden`, sin foco ni clic) y no sustituyen al contador retirado. Una región
  viva (`role="status"`) anuncia «Foto N de M»: queda en `aria-live="off"` mientras el avance es
  automático y pasa a `polite` cuando está en pausa, con el puntero encima o con el foco dentro. El
  contenedor muestra un anillo de foco interior, para que `overflow-hidden` no lo recorte. Una sola
  foto no muestra controles (ni flechas, ni puntos, ni pausa). Sin fotos, el panel muestra el logo
  sobre una placa blanca. **Sin overlay**: la dirección y los horarios no se pintan encima de las
  fotos; siguen en el pie.
- **Reserva**: fondo tenue derivado del primario. En escritorio, dos columnas: a la izquierda una
  tarjeta de invitación («Reserva tu cita en pocos pasos», con icono de calendario y una muela
  plana dibujada) y una tarjeta de confianza («Tus datos están seguros»); a la derecha la tarjeta
  del formulario, con un paso a paso visible de cuatro pasos (Procedimiento, Profesional, Fecha,
  Hora) que marca en cuál va según lo elegido. El primer paso ofrece los procedimientos como
  tarjetas con icono, duración y precio, en lugar de un desplegable; los pasos siguientes son los
  mismos de siempre. En pantallas angostas las tarjetas se apilan y el formulario va último.
  Continuar es una píldora de ancho completo y navega a
  `/agendar?paso=2&odontologo=…&procedimiento=…&fecha=…&hora=…`; el flujo revalida la franja
  contra la API y, si ya no está libre, arranca en el paso 1 con el mismo aviso de conflicto.
  `/agendar` sin parámetros conserva los tres pasos (CP-RF07-01 y las suites E2E). La tarjeta
  «Próximos horarios» sigue retirada: repetía el horario de apertura de la clínica y dejaba una
  columna vacía en escritorio y contenido no accionable en el teléfono.
- **Nuestro equipo**: una fila horizontal de tarjetas, una por persona, con un retrato en `4/5`
  arriba (la foto o las iniciales sobre el tono suave) y el nombre y el cargo debajo. La fila se
  desplaza en horizontal con las flechas laterales en escritorio y con el gesto de deslizar en el
  teléfono. La fila repite el personal tres veces y se recentra en la copia real cuando se acerca a
  un extremo, así después de la última sale la primera y al revés, sin detenerse en ninguno de los
  dos lados. La descripción completa sigue en la ficha que abre cada tarjeta.
- **Pie**: cierra la página con el tono profundo de la clínica y las esquinas superiores
  redondeadas; el logo va sobre una placa blanca para que el wordmark oscuro se lea. Mantiene
  contacto y horarios.

## 5. Pruebas

- Backend: `ClinicGalleryUploadTest`, `AddClinicGalleryImageServiceTest`,
  `UpdateClinicGalleryServiceTest` y `ClinicGalleryIntegrationTest` (subida, listado, borrado
  lógico, orden, límite, 401/403, aislamiento entre clínicas, respuesta pública).
- Frontend: `clinic-gallery.spec.ts`, el contrato de la portada en `landing-page.spec.ts`, el
  traspaso al paso 2 en `booking-flow.spec.ts` y las pruebas de «Marca» en
  `clinic-settings-form.spec.ts` y `clinic-settings-page.spec.ts`.
- E2E: `CP-RF07-01` gana el recorrido portada → paso 2.

**Plan de pruebas:** no hay caso CP para la galería ni para el nuevo orden de la portada. Se
trata como cambio de interfaz cubierto por RNF01 (compatibilidad) y RNF02 (accesibilidad) y se
registra en la tabla de control de cambios; si el equipo decide que lleva casos funcionales, es
una revisión del plan antes de cerrar.
