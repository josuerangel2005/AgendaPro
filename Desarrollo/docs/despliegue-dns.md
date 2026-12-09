# Despliegue de dominios

Cómo cada clínica termina sirviéndose en su propio host: dominio comodín de la plataforma,
dominio propio de una clínica, registros DNS y comprobaciones. Implementa la tarea **B9**
sobre la especificación `saas-multi-tenant-spec.md` §7.

> **Nota (migración a AWS).** El destino de producción de la API pasa a ser una VM
> EC2 t4g.small en AWS servida por Caddy. Desde esa migración, el `rewrite` de
> `frontend/vercel.json` apunta a `https://api.agendapro.co/api/:path*` y el host reservado de
> la plataforma es `api.agendapro.co`. Las referencias al host del proxy Raspberry Pi +
> Tailscale que aparecen más abajo describen la instalación anterior y se conservan como
> historial; el procedimiento de dominios de clínicas no cambia.

## Qué configura el repositorio y qué no

Los hosts de las clínicas **no están en el código**: se dan de alta en el panel de Vercel y
en la tabla `dominios_clinica`. `frontend/vercel.json` no enumera hosts; sus reglas de
encabezados y sus `rewrites` aplican a cualquier dominio que el proyecto de Vercel sirva, así
que añadir una clínica no toca ese archivo.

| Pieza | Dónde vive | Qué hace |
| --- | --- | --- |
| `rewrites` de `frontend/vercel.json` | repositorio | `/api/:path*` → `https://rpi-edge-node.taile6a422.ts.net/api/:path*` (el proxy hacia la API) y caída de cualquier ruta a `/index.html`. |
| Encabezados de `frontend/vercel.json` | repositorio | CSP y cabeceras de seguridad, idénticas para todos los hosts (§6.2). |
| Dominios del proyecto | panel de Vercel | qué hosts sirven la aplicación y con qué certificado. |
| `X-Clinic-Slug` / `X-Clinic-Host` | `frontend/src/app/core/clinic/clinic-slug.interceptor.ts` | en `{slug}.{dominio de plataforma}` envía `X-Clinic-Slug` con el slug; en un dominio propio envía `X-Clinic-Host` con el host exacto. Es lo que identifica la clínica en las llamadas `/api/v1/**`. |
| Resolución de la clínica | backend, `shared/tenancy/TenantResolutionFilter.java` | cabecera `X-Clinic-Slug`; si no, `X-Clinic-Host` solo si coincide exactamente con un dominio verificado de una clínica activa; si no hay cabecera, el `Host` de la petición. |
| Propiedades de plataforma | backend, `application.properties` | `app.platform.domain=agendapro.co`, `app.platform.admin-domain=admin.agendapro.co`, `app.platform.reserved-hosts=rpi-edge-node.taile6a422.ts.net`. |

## Hosts de una instalación

| Host | Quién lo sirve | Clínica que resuelve |
| --- | --- | --- |
| `agendapro.co` | Vercel (dominio del proyecto) | ninguna: es el host de la plataforma; solo entra una cuenta `PLATAFORMA`. |
| `admin.agendapro.co` | Vercel | ninguna: panel de plataforma. |
| `{slug}.agendapro.co` | Vercel (comodín) | la clínica con ese `slug`; un slug desconocido es 404 `clinic_not_found`. |
| dominio propio de la clínica | Vercel (dominio del proyecto) | la clínica dueña de la fila verificada en `dominios_clinica`. |
| `rpi-edge-node.taile6a422.ts.net` | el proxy, destino del `rewrite` | reservado: nunca puede ser dominio de una clínica (`app.platform.reserved-hosts`). |

## 1. Dominio comodín de la plataforma (operador)

Lo hace una persona en Vercel y en el proveedor de DNS del dominio de la plataforma; nada de
esto se configura desde el repositorio.

1. **Vercel → proyecto del frontend → Settings → Domains → Add**: añadir `agendapro.co` y
   `*.agendapro.co` al mismo proyecto. El comodín cubre `{slug}.agendapro.co` para toda
   clínica nueva sin volver a tocar Vercel.
2. **DNS en el proveedor del dominio** (los valores exactos los muestra Vercel en esa misma
   pantalla; los habituales son):

   ```dns
   agendapro.co.        A      76.76.21.21
   *.agendapro.co.      CNAME  cname.vercel-dns.com.
   ```

   Si el proveedor permite `ALIAS`/`CNAME` en el ápice, úsalo en lugar del `A`: así Vercel
   puede cambiar su dirección sin que nadie edite el DNS otra vez.
3. **Certificado**: Vercel emite uno por host. Esperar a que `*.agendapro.co` figure como
   *Valid Configuration*; los subdominios futuros heredan el certificado del comodín.
4. **Comprobar** (ver §5): `dig`, `curl -sI` y una petición pública a la API.

## 2. Dominio propio de una clínica (operador + panel de plataforma)

1. El dominio lo aporta la clínica y su DNS lo edita quien administra ese dominio; hay que
   poder crear un `CNAME` (o un `A` si es el ápice).
2. **Vercel → Settings → Domains → Add**: `clinica.com`. Añadir también `www.clinica.com` y
   dejar el que no sea canónico como redirect al principal, para que el sitio no se sirva dos
   veces.
3. **DNS de la clínica**, apuntando a Vercel (los valores los muestra Vercel al añadir el
   dominio):

   ```dns
   www.clinica.com.     CNAME  cname.vercel-dns.com.
   clinica.com.         A      76.76.21.21        # solo si el proveedor no permite CNAME/ALIAS en el ápice
   ```

4. Esperar a que Vercel marque el dominio como *Valid Configuration* (incluye el certificado).
   Un dominio que todavía apunta a otro sitio no cambia nada en la aplicación.
5. **Panel de plataforma**: entrar en `/plataforma` con una cuenta `PLATAFORMA`, buscar la
   fila de la clínica, pulsar «Dominio propio», escribir **solo el nombre del dominio** (sin
   `https://` ni rutas) y «Guardar dominio». Eso llama a
   `PATCH /api/v1/platform/clinics/{id}` con `customDomain`, que escribe la fila en
   `dominios_clinica` con `verificado = true` y deja sin verificar los dominios anteriores de
   esa clínica.
6. **Comprobar** que `https://clinica.com` muestra el nombre, el logo y el horario de esa
   clínica, y que `https://clinica.com/api/v1/public/clinic` responde 200 con su perfil.

El dominio propio también cambia el enlace de gestión de citas: sin `app.manage-link-base`,
el backend arma `https://<dominio verificado de la clínica>/cita/<token>` (su primer dominio
verificado o, si no tiene, `https://{slug}.{app.platform.domain}/cita/`). Si el dominio de
una clínica cambia, hay que revisar el prefijo del botón de la plantilla de WhatsApp en la
consola de Meta (ver §6).

## 3. Cuándo se acepta un dominio propio

El backend solo sirve una clínica desde un `Host` cuando se cumple todo esto:

- existe una fila en `dominios_clinica` para ese host con `verificado = true`;
- la clínica está `activa` (`clinicas.activa`);
- el host no está reservado ni es un subdominio de `app.platform.domain`
  (`UpdatePlatformClinicService` los rechaza) y no pertenece ya a otra clínica
  (`CLINIC_DOMAIN_TAKEN`, índice único sobre `lower(dominio)` en `V15__clinic_domain_lower_unique.sql`);
- la petición no trae un `X-Clinic-Slug` que apunte a otra clínica.

Un dominio **registrado pero no verificado** (o de una clínica inactiva) no cae al respaldo:
responde 404 `clinic_not_found`. Consulta de solo lectura para ver el estado real:

```sql
select d.dominio, d.verificado, c.slug, c.activa
  from dominios_clinica d
  join clinicas c on c.id_clinica = d.id_clinica
 order by c.slug, d.dominio;
```

La verificación de hoy es la que hace el operador al guardar el dominio en el panel después
de comprobar Vercel: no hay una prueba automática de DNS en el backend.

## 4. Cómo llega el host a la API, y por qué `X-Forwarded-Host` no se acepta de cualquiera

El navegador habla siempre con el mismo origen: `/api/:path*` lo reescribe el proxy de Vercel
hacia `rpi-edge-node.taile6a422.ts.net`, así que **la API no ve el host de la clínica en el
`Host`** (ve el del proxy, que está en `app.platform.reserved-hosts`). La clínica viaja en la
cabecera `X-Clinic-Slug` (subdominios de la plataforma) o `X-Clinic-Host` (dominios propios),
que el interceptor del frontend calcula desde `location.hostname` y que el `rewrite` reenvía. No hace falta CORS por clínica mientras el frontend use el
`rewrite`; el backend además añade en caliente los dominios verificados a los orígenes CORS
permitidos (`SecurityConfig#corsConfigurationSource`).

`X-Forwarded-Host` es el otro camino para que la API conozca el host original. **Cualquier
cliente puede escribir esa cabecera**: si se aceptara sin más, un paciente podría declarar el
host de otra clínica y cambiar el tenant, el enlace de gestión o el 404. Por eso solo se
honra cuando la petición llega del proxy —la única ruta por la que el navegador no controla
las cabeceras— y el backend, además, solo la reescribe sobre el `Host` con el mecanismo de
Spring (`server.forward-headers-strategy=framework`). Hoy **no está activado** en
`application.properties` ni hay un filtro que lea `X-Forwarded-Host`: es deuda del backend
(§7), no del frontend, y el alta de dominios funciona sin él porque la clínica viaja en
`X-Clinic-Slug` o `X-Clinic-Host`. Ver §6.

## 5. Comprobaciones

Desde cualquier máquina con `dig` y `curl`:

```bash
# 1) DNS: el comodín y un host de clínica existen y apuntan a Vercel
dig +short agendapro.co
dig +short villadent.agendapro.co

# 2) Vercel responde y la aplicación se sirve en ese host
curl -sI https://villadent.agendapro.co | grep -iE '^(HTTP|server|x-vercel)'

# 3) la API resuelve la clínica de ese host (200 con su nombre en el cuerpo)
curl -s https://villadent.agendapro.co/api/v1/public/clinic | head -c 300

# 4) un slug desconocido es 404 clinic_not_found
curl -s -o /dev/null -w '%{http_code}\n' -H 'X-Clinic-Slug: no-existe' \
  https://villadent.agendapro.co/api/v1/public/clinic

# 5) dominio propio recién verificado: sirve esa clínica y no la de otro
curl -sI https://clinica.com | grep -iE '^(HTTP|x-vercel)'
curl -s https://clinica.com/api/v1/public/clinic | head -c 300
```

En local no hace falta DNS: `{slug}.localhost` resuelve la clínica del slug
(`demo.localhost`, `villadent.localhost`), y sin `Host` útil la petición pública cae en la
clínica por defecto de desarrollo.

## 6. Pendientes y tareas que no son del repositorio

**Backend (especificación §7, sin implementar todavía; no lo arregla el frontend):**

- `server.forward-headers-strategy=framework` y el filtro que solo acepta `X-Forwarded-Host`
  del proxy. Hasta entonces la API se orienta por `X-Clinic-Slug`, `X-Clinic-Host` y por el
  `Host` que le reenvía el proxy.
- Vaciar `APP_DEFAULT_CLINIC_SLUG` en producción antes de que entre la segunda clínica: con
  el respaldo puesto, una petición pública sin slug y con `Host` desconocido sigue cayendo en
  Villadent.
- ~~La primera etiqueta del host propio tiene que coincidir con el `slug` de la clínica.~~
  Resuelto: en un dominio propio el interceptor ya no envía `X-Clinic-Slug` sino
  `X-Clinic-Host` con el host exacto, y el backend lo acepta solo si es un dominio verificado
  de una clínica activa (`CP-RF14-20`, `CP-RF14-21`). `clinica.com` funciona para `sanrafael`.

**Operador:**

- Dominio comodín y cada dominio propio añadidos en Vercel, con su DNS y su certificado
  (§1 y §2).
- `APP_MANAGE_LINK_BASE` vacío en producción, para que el enlace de gestión use el dominio
  de la clínica; solo se fija en desarrollo y e2e.
- **Meta:** una sola app de Meta de la plataforma; cada clínica con su propia WABA y su
  número. Los botones de las plantillas de recordatorio y confirmación llevan una URL fija,
  así que al cambiar el dominio de una clínica hay que revisar en la consola de Meta que el
  prefijo de ambas sea el host público correcto `<dominio de la clínica>/cita/` y que las
  plantillas sigan aprobadas.
