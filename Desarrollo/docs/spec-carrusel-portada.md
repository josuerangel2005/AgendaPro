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

Orden: carrusel, primer paso del agendamiento con «Próximos horarios» a su derecha, «Nuestro
equipo», pie sin cambios. «¿Cómo funciona?» sale de la página.

- **Carrusel** (`clinic-gallery.ts`): ocupa todo el ancho de la pantalla y va pegado al
  encabezado, sin contenedor ni marco redondeado; el resto de la página conserva su contenedor.
  El marco usa una proporción por punto de quiebre
  (`3/2` en móvil, `16/9` desde 640 y `13/5` desde 1024) y un alto acotado
  (`min-h-[12.6rem]`, `max-h-[min(63vh,30.6rem)]`), de modo que el zoom del navegador o una pantalla
  baja no conviertan el banner en una pared; la imagen lo cubre con `object-cover`. Avanza solo cada
  4 s y la fila de fotos se desliza 1 s hacia el lado del cambio, para que se vea una foto dar
  paso a la siguiente. La fila lleva una copia de la última antes de la primera y una copia de la
  primera después de la última: al llegar al final sigue avanzando hacia la derecha, la copia entra
  y se cambia por la foto real sin transición, sin salto hacia atrás (y lo mismo al ir hacia la
  izquierda). Con `prefers-reduced-motion` no hay avance automático ni deslizamiento. Flechas de 44 px, flechas del teclado y swipe. Primera imagen con `fetchpriority`, el resto bajo demanda; las
  URLs de Cloudinary se transforman a `f_auto,q_auto,w_1600`. Las flechas van una a cada lado,
  centradas verticalmente, circulares y con el color primario de la clínica. El contador de fotos
  ya no se muestra. Una sola foto no muestra controles. Sin fotos, banda de marca con el logo. **Sin overlay**: la dirección y los
  horarios no se pintan encima de las fotos; siguen en el pie.
- **Nuestro equipo**: una fila horizontal de tarjetas, una por persona, con su foto circular
  arriba (o las iniciales), el nombre y el cargo. La fila se desplaza en horizontal con las
  flechas laterales en escritorio y con el gesto de deslizar en el teléfono. La fila repite el
  personal tres veces y se recentra en la copia real cuando se acerca a un extremo, así después
  de la última sale la primera y al revés, sin detenerse en ninguno de los dos lados. La
  descripción completa sigue en la ficha que abre cada tarjeta.
- **Paso 1 y «Próximos horarios»**: `next-slots.ts` recupera la tarjeta que lee los próximos
  días con cupo. En escritorio comparten fila: el paso ocupa el ancho disponible y la tarjeta
  toma `20rem` a su derecha desde 1024; en móvil el paso va primero y la tarjeta debajo.
- **Paso 1**: `booking-step-one.ts`, el mismo markup, ids y textos que el flujo. Continuar
  navega a `/agendar?paso=2&odontologo=…&procedimiento=…&fecha=…&hora=…`; el flujo revalida la
  franja contra la API y, si ya no está libre, arranca en el paso 1 con el mismo aviso de
  conflicto. `/agendar` sin parámetros conserva los tres pasos (CP-RF07-01 y las suites E2E).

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
