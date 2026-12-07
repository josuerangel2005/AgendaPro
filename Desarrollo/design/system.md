# Sistema de diseño — Villadent AgendaPro

Tokens tomados del código, no inventados. Fuentes: `Desarrollo/frontend/src/styles.css` y
`Desarrollo/frontend/src/app/core/services/tokens.ts`. La app es **monocroma**: el acento es la
tinta, así que una página de producto no necesita color propio para sentirse parte del producto.

## Color

| Token | Valor | Uso |
|---|---|---|
| `--p-bg` | `#ffffff` | Fondo de la página |
| `--p-surface` | `#f4f4f4` | Tarjetas y paneles, un paso bajo el blanco |
| `--p-ink` | `#171717` | Texto principal (nunca `#000`) |
| `--p-muted` | `#6b6b6b` | Texto secundario y etiquetas |
| `--p-accent` | `#171717` | El acento es la tinta |
| `--p-action` | `#171717` | Relleno del botón primario |
| `--p-action-ink` | `#ffffff` | Etiqueta del botón primario |
| `--p-inv-bg` | `#171717` | Fondo de la banda oscura |
| `--p-inv-surface` | `#242424` | Tarjeta sobre banda oscura |
| `--p-inv-ink` | `#ffffff` | Texto sobre banda oscura |
| `--p-inv-muted` | `#9e9e9e` | Texto secundario sobre banda oscura |

Regla del proyecto: este paleta no lleva el color de ninguna clínica. El color de marca de un
inquilino se inyecta en tiempo de ejecución (`--clinic-primary`) y **no** aplica aquí.

### Marca de AgendaPro

Solo las superficies del producto (la landing) usan el color propio de AgendaPro, tomado del
chulito del logo. Las clínicas conservan el suyo.

| Token | Valor | Uso |
|---|---|---|
| `--brand-from` | `#3646bd` | Inicio del degradado de los botones primarios |
| `--brand-to` | `#9b50dc` | Fin del degradado; el texto blanco mide al menos 4.59:1 en todo el degradado |
| `--brand` | `#5b45d0` claro · `#a99bf7` oscuro | Texto e íconos de acento: `#5b45d0` mide 6.55:1 sobre blanco; `#a99bf7` mide 7.44:1 sobre `#171717` y 5.23:1 sobre el punto más claro del fondo (`#333336`), ambos ≥ AA |

La landing usa su propia superficie (`.brand-surface` en `styles.css`), siempre oscura y sin
botón de tema: fondo casi negro (`#0b0b0c`) con una luz gris carbón al centro (`#333336`), fija
a la ventana; tarjetas y bordes en grises neutros. No toca el tema del resto de la app. El logo nuevo es la pieza de la marca tal cual, recortada de su fondo, en
`public/brand/agendapro-mark.png` (256 px, fondo transparente): la A doblada como una cinta, cara frontal `#f3f3f5` y cara
interior `#a3abb6`–`#c8c9d1`, y el chulito de `#2239ac` en la base a `#ba68f2` en la punta. El
encabezado lo muestra junto al nombre y los puntos de la portada lo muestrean píxel a píxel, con
su color. El resto de la app conserva la marca neutra anterior.

## Tipografía

| Token | Valor | Uso |
|---|---|---|
| `--font-sans` | `'Inter', system-ui, sans-serif` | Única familia; Inter se sirve local |
| `--t-label` | `13px` / `1.4` | Etiquetas y texto de ayuda |
| `--t-small` | `14px` / `1.5` | Texto secundario |
| `--t-body` | `16px` / `1.55` | Cuerpo de lectura |
| `--t-lead` | `18px` / `1.5` | Entradilla |
| `--t-card` | `18px` / `1.3` | Título de tarjeta |
| `--t-h3` | `24px` / `1.2` | Subtítulo |
| `--t-stat` | `clamp(28px, 0.952vw + 24.29px, 38px)` / `1` | Cifras |
| `--t-h2` | `clamp(30px, 1.72vw + 23.3px, 48px)` / `1.1` | Título de sección |
| `--t-h1` | `clamp(38px, 3.24vw + 25.4px, 72px)` / `1.04` | Titular |
| `--display-tracking` | `-0.03em` | Tracking del titular |
| `--display-tracking-xl` | `-0.038em` | Tracking del `h1` de portada |

## Espaciado y radio

| Token | Valor | Uso |
|---|---|---|
| `--r-sm` | `8px` | Campos, botones, chips |
| `--r-md` | `12px` | Tarjetas internas |
| `--r-lg` | `20px` | Contenedor de sección |
| `--r-btn` | `8px` | Botón |

Escala de espacio: múltiplos de 4 (`4 8 12 16 24 32 48 64 96`). Sin sombras: la app separa con
bordes de 1 px y con el paso de superficie, no con elevación.

## Componentes

| Componente | Regla |
|---|---|
| Botón primario | Relleno `--p-action`, etiqueta `--p-action-ink`, alto 44 px, radio `--r-btn`, foco visible de 2 px con anillo separado |
| Botón secundario | Borde de 1 px, fondo transparente, etiqueta `--p-ink` |
| Tarjeta | Fondo `--p-surface`, borde de 1 px `#e5e5e5`, radio `--r-md`, sin sombra |
| Banda | Sección de fondo `--p-inv-bg` con texto `--p-inv-ink`; máximo una por página |
| Contenedor | Ancho máximo 1600 px, relleno lateral 16 px (24 px desde 640) |
| Foco | Anillo de 2 px con `outline-offset: 2px`, nunca `outline: none` |
