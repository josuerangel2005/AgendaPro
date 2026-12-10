# Despliegue en producción

El frontend sigue en Vercel. El backend y PostgreSQL 16 se ejecutarán en la
misma instancia **AWS EC2 t4g.small** (ARM64, 2 vCPU, 2 GiB, Ubuntu 24.04) en
`us-east-2`, con Docker Compose y Caddy para TLS. El cambio desde Raspberry Pi
+ Tailscale no modifica el código de la aplicación ni `vercel.json`.

**Antes de aprovisionar:** confirma Free plan en Billing. No uses una cuenta
Paid ni asumas que los créditos impiden cargos. Véase el
[procedimiento de AWS](../deploy/aws/README.md).

## Arquitectura

```mermaid
flowchart LR
  U[Paciente y personal] -->|HTTPS| V[Vercel<br/>agendapro.co + *.agendapro.co]
  V -->|rewrite /api/*| C[Caddy en la VM de EC2<br/>api.agendapro.co con TLS]
  C -->|api:8080| A[API Spring Boot<br/>Docker, ARM64]
  A -->|db:5432| P[(PostgreSQL 16+<br/>contenedor db, Docker)]
  M[Meta WhatsApp Cloud API] -->|webhook HTTPS| V
  A -->|recordatorios 18:00 y 08:00| M
```

El navegador siempre habla con el mismo origen (`agendapro.co` o
`{slug}.agendapro.co`); Vercel reescribe `/api` al host del proxy y la clínica
viaja en `X-Clinic-Slug`. Por eso no hace falta CORS por clínica mientras se use
el rewrite (`Desarrollo/docs/despliegue-dns.md`, sección 4).

## Costos y cobertura

El objetivo es USD 0 mientras estén vigentes el Free plan y sus créditos.
Consulta [costos y caducidad](../deploy/aws/README.md#costo). Una instancia,
un volumen raíz y una IPv4 pública; sin RDS ni balanceador.

## Paso a paso

1. Desde la cuenta elegible, crea el [stack de CloudFormation](../deploy/aws/README.md)
   en Ohio con la AMI Canonical ARM64 y el par de claves existente.
2. Usa la Elastic IP de la salida del stack para conectar como `ubuntu` desde
   la IPv4 autorizada. El security group permite SSH solo desde ese `/32` y
   publica únicamente HTTP y HTTPS para clientes.
3. Copia `bootstrap-vm.sh` y ejecútalo con `sudo`. Instala Docker y Compose,
   configura 2 GiB de swap, prepara `/opt/agendapro` e instala el timer de
   backups. Copia los archivos de despliegue según la
   [guía CI/CD](pipeline-ci-cd.md#configuración-única-de-la-vm).

### 4. DNS

Crear un registro `A` para `api.agendapro.co` apuntando a la IP pública de la
instancia. Caddy pedirá el certificado TLS automáticamente cuando el DNS ya
resuelva. El dominio principal y los comodines siguen en Vercel.

### 5. Docker y la base de datos

Usa [docker-compose.prod.yml](../deploy/docker-compose.prod.yml) como fuente de
verdad. PostgreSQL usa una red interna sin puerto publicado; Caddy llega a la
API por `api:8080`. Los archivos `api.env` y `db.env` quedan en la VM con
permisos 0600, no en Git.

| Servicio | Límite | Ajustes |
| --- | --- | --- |
| API | 1 GiB | `-XX:MaxRAMPercentage=50`: hasta 512 MiB aproximados de heap; los ~512 MiB restantes se comparten entre metaspace, pilas, buffers y demás memoria nativa. |
| PostgreSQL | 512 MiB | `shared_buffers=128MB`, `max_connections=30`: dos pools Hikari sin máximo explícito (10 por defecto cada uno) y 10 conexiones de margen para Flyway y administración. |
| Caddy | 128 MiB | TLS y proxy inverso. |

En una máquina mayor, los límites se ajustan con `API_MEM_LIMIT`,
`DB_MEM_LIMIT` y `CADDY_MEM_LIMIT`. El modo estándar de créditos CPU puede
reducir el rendimiento bajo carga sostenida; no cambiar a Unlimited.

`init-db.sh` crea los roles al inicializar un volumen vacío. Flyway migra como
propietario y `deploy.sh` retira a `agendapro_app` los permisos de escritura
sobre `flyway_schema_history` y `roles` después de verificar salud e imagen.

### 6. Imagen de producción

Usa [Dockerfile.prod](../backend/Dockerfile.prod), no el Dockerfile de
desarrollo. El [pipeline](pipeline-ci-cd.md) publica imágenes ARM64 en GHCR.
Si el runner no puede acceder por SSH, un operador autorizado puede publicar
la imagen por separado y desplegar su etiqueta desde la IPv4 permitida.

### 7. Variables de entorno

Configura `/opt/agendapro/api.env` y `/opt/agendapro/db.env` con permisos
`0600` y dueño igual al usuario de despliegue. Usa los archivos
[`api.env.example`](../deploy/api.env.example) y [`db.env.example`](../deploy/db.env.example).
Nunca escribas valores reales en el repositorio.

**Doppler como fuente de los secretos.** Los valores de `api.env` viven en
Doppler (proyecto `agendapro`, config `prd`). La VM guarda un token de servicio
de solo lectura en `state/doppler-token` (`0600`), y `deploy.sh` ejecuta
[`sync-secrets.sh`](../deploy/sync-secrets.sh) antes de levantar el stack:
descarga los secretos, comprueba que traigan `SPRING_PROFILES_ACTIVE`, respalda
el archivo anterior como `api.env.bak-<fecha>` y lo reemplaza. Sin token no
hace nada, y si Doppler falla o responde algo inválido conserva el `api.env`
actual, así que nunca bloquea un despliegue. Para cambiar un secreto: edítalo en
Doppler y ejecuta `./sync-secrets.sh` y `./deploy.sh "$(cat state/current_tag)"`
en la VM, o espera al siguiente despliegue. `db.env` y `.env` siguen siendo
archivos locales de la VM.

| Variable | Uso |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `production` (nunca `demo` ni `e2e`). |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Conexión del rol `agendapro_app`; host `db`, puerto `5432`. |
| `DB_OWNER_USER`, `DB_OWNER_PASSWORD` | Flyway. |
| `PLATFORM_DB_URL`, `PLATFORM_DB_USER`, `PLATFORM_DB_PASSWORD` | Rol `agendapro_platform`. |
| `JWT_SECRET` | Firma de sesiones, mínimo 32 bytes. |
| `APP_CREDENTIALS_KEY` | Cifrado de credenciales almacenadas. |
| `APP_CREDENTIALS_KEY_PREVIOUS`, `APP_CREDENTIALS_REENCRYPT` | Clave retirada durante una rotación y comando de re-cifrado (ver 7.1). |
| `APP_RATE_LIMIT_CLINIC_STAFF_PER_MINUTE`, `APP_RATE_LIMIT_CLINIC_PUBLIC_PER_MINUTE` | Cupo por clínica: personal autenticado y sitio público (por clínica + IP); 600/min por defecto. |
| `APP_PLATFORM_DOMAIN`, `APP_PLATFORM_ADMIN_DOMAIN` | Dominio de la plataforma. |
| `APP_PLATFORM_RESERVED_HOSTS` | Host que ve la API detrás del proxy; ver paso 10. |
| `APP_DEFAULT_CLINIC_SLUG` | Vacío en producción. |
| `APP_MANAGE_LINK_BASE` | Vacío en producción; el enlace usa el host de la clínica. |
| `APP_EMAIL_*` | SMTP de verificación y recuperación. |
| `APP_WHATSAPP_API_URL`, `APP_WHATSAPP_APP_SECRET`, `APP_WHATSAPP_WEBHOOK_VERIFY_TOKEN` | WhatsApp Cloud API. |
| `META_APP_ID`, `META_CONFIG_ID`, `META_GRAPH_VERSION` | Embedded Signup. |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE` | Monitoreo de errores en Sentry (proyecto `agendapro-server`): DSN, `production` y `0.1`. Vacío, el SDK queda apagado. `SENTRY_RELEASE` lo pone `docker-compose.prod.yml` con la etiqueta de la imagen. |

Dentro de la red de Docker no hace falta TLS entre la API y PostgreSQL; la
conexión usa `jdbc:postgresql://db:5432/agendapro`. El puerto 5432 nunca se
publica fuera de la VM.

#### 7.1 Rotación de la llave de credenciales (RNF06)

Las credenciales de WhatsApp, el buzón SMTP y el segundo factor del personal se
guardan con AES-GCM y la llave `APP_CREDENTIALS_KEY`. Cada secreto lleva su
clínica como dato asociado (AAD), así que copiar el cifrado de una clínica a otra
fila no lo descifra: se trata como «sin credenciales» y la clínica debe volver a
conectarse. El formato incluye un prefijo de versión, de modo que la llave se
puede rotar sin perder el acceso a lo ya guardado.

Para rotar la llave:

1. Genera una llave nueva y larga y aleatoria. En Doppler (o en `api.env`),
   coloca la nueva en `APP_CREDENTIALS_KEY` y la actual en
   `APP_CREDENTIALS_KEY_PREVIOUS`.
2. Despliega sin re-cifrar todavía. Las credenciales guardadas con la llave
   anterior se siguen leyendo: el cifrador prueba la clave actual y luego la
   anterior. Las filas del formato legado (sin AAD ni versión) también se leen.
3. Ejecuta una sola vez el re-cifrado: arranca la API con
   `APP_CREDENTIALS_REENCRYPT=true` (o `--app.credentials.reencrypt=true`). El
   comando reescribe cada credencial con la llave y la clínica actuales y
   registra **solo conteos** (re-cifradas, ya al día, fallidas); nunca escribe
   secretos en el log. Es idempotente: una segunda ejecución no cambia filas.
4. Comprueba en el log que no hay fallidas, vuelve a dejar
   `APP_CREDENTIALS_REENCRYPT=false` y retira `APP_CREDENTIALS_KEY_PREVIOUS`.

Si retiras la clave anterior antes de terminar el re-cifrado, las filas que
todavía la usan dejan de leerse (fallo controlado, nunca un 500 con detalles):
vuelve a poner `APP_CREDENTIALS_KEY_PREVIOUS` y repite el paso 3.

El freno por clínica (CP-RNF07-01) se cuenta en memoria por instancia, en
ventanas de un minuto: 600 peticiones/minuto del personal autenticado por
clínica y 600 peticiones/minuto del sitio público por clínica + IP, encima de los
límites por IP ya existentes. Con varias instancias cada una aplica su propio
cupo y un reinicio reinicia las ventanas. Se configura con
`APP_RATE_LIMIT_CLINIC_STAFF_PER_MINUTE` y
`APP_RATE_LIMIT_CLINIC_PUBLIC_PER_MINUTE`; `APP_RATE_LIMIT_ENABLED=false` apaga
todo el freno.

### 8. Arranque con Docker Compose y Caddy

Copia `Caddyfile`, `docker-compose.prod.yml`, `init-db.sh`, `deploy.sh` y
`backup-db.sh` a `/opt/agendapro`. Configura `API_DOMAIN` y `API_IMAGE` en
`.env`, y usa `./deploy.sh <tag>` para validar la imagen arrancada y aplicar
los REVOKE. Caddy obtiene el certificado si el DNS y los puertos están listos.
Comprueba el consumo con `docker stats` antes de transferir tráfico.

### 9. Respaldos y restauración

El timer de `bootstrap-vm.sh` ejecuta `backup-db.sh` a diario. Con
`BACKUP_S3_BUCKET` configurado, cada respaldo local se cifra con la clave
pública GPG y se sube al bucket privado del stack: la copia sale de la VM de
forma automática, sin claves de acceso en archivos y sin KMS (SSE-S3). La clave
privada se guarda fuera del servidor. La restauración se hace con
`restore-db.sh`, que descarga la copia, la descifra y la aplica a una base
desechable; restaurar sobre producción exige `--target production --yes`.
Consulta los [comandos de restauración](pipeline-ci-cd.md#backups-y-restauración).

`backup-db.sh` conserva los respaldos locales `KEEP_DAYS` días (7 por defecto) y
el bucket expira las copias cifradas a los 30 días. Cuando la plataforma elimina
una clínica (RF16), la purga de sus datos es inmediata y solo queda una fila
«lápida» con el slug reservado; los respaldos diarios anteriores a la baja
conservan esos datos hasta que la rotación los borra, como máximo **30 días**
(7 en la VM y 30 en S3). Ese plazo es el que debe reflejarse en la política de
privacidad y en las respuestas a solicitudes de supresión.

### 10. Cortar Vercel y Meta hacia el nuevo backend

1. Dominio: `agendapro-app.me` (gratis un año con el GitHub Student Pack, en
   Namecheap, sin renovación automática). Sus nameservers son los de Vercel
   (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`), lo que permite el comodín
   `*.agendapro-app.me` para los sitios de las clínicas. En el DNS de Vercel,
   `api.agendapro-app.me` es un registro A hacia la Elastic IP de la instancia.
   Hosts del frontend: `agendapro-app.me` y `www.agendapro-app.me` muestran la
   página de presentación del producto; `admin.agendapro-app.me`, el panel de la
   plataforma; `<slug>.agendapro-app.me`, el sitio de cada clínica.
2. El rewrite `/api/:path*` de `Desarrollo/frontend/vercel.json` apunta a
   `https://api.agendapro-app.me/api/:path*`, y `API_DOMAIN=api.agendapro-app.me`
   en `/opt/agendapro/.env` para que Caddy obtenga su certificado.
3. En `/opt/agendapro/api.env`: `APP_PLATFORM_DOMAIN=agendapro-app.me` (la API lo
   publica en `GET /api/v1/public/platform` y el frontend lo lee al arrancar, sin
   recompilar) y `APP_PLATFORM_RESERVED_HOSTS` con `api.agendapro-app.me`, para
   que la API trate ese host como plataforma y no resuelva una clínica.
4. Repuntar la URL del webhook de Meta a `https://api.agendapro-app.me/api/v1/public/whatsapp/webhook`
   y volver a verificar con el token configurado.
5. Mantener la Pi encendida hasta que el smoke test pase en AWS.

`server.forward-headers-strategy` sigue sin configurarse: hoy la clínica viaja
en `X-Clinic-Slug` y `X-Forwarded-Host` no se usa
(`Desarrollo/docs/despliegue-dns.md`, sección 7). Este plan no cambia ese
comportamiento.

### 11. Despliegue continuo

Consulta [el pipeline](pipeline-ci-cd.md). El runner que hace SSH necesita
salir desde el `/32` autorizado. Mientras no haya un runner aprobado con esa
salida, despliega manualmente desde ese host con `./deploy.sh <tag>`.

### 12. Caducidad y respaldos

El Free plan termina a los seis meses o al agotar los créditos. Exporta un
respaldo verificable fuera de EC2 antes de la caducidad, la baja o cualquier
reemplazo: el volumen raíz se elimina al terminar la instancia.

## Rollback

- La Pi no se apaga hasta que el smoke test pase contra AWS.
- Para volver atrás: restaurar el rewrite de Vercel y `APP_PLATFORM_RESERVED_HOSTS`
  anteriores, y repuntar el webhook de Meta a la URL previa.
- La base de datos de la Pi se conserva como respaldo hasta validar los
  `pg_dump` diarios de EC2.

## Pruebas de despliegue

El script `Desarrollo/deploy/smoke-test.sh` comprueba solo endpoints públicos de
lectura y rutas de rechazo; no inicia sesión, no escribe datos y no imprime
secretos. Cada verificación se mapea a un caso del plan de pruebas.

| Verificación | Caso o requisito | Qué espera |
| --- | --- | --- |
| API viva | Despliegue | `GET /api/v1/public/platform` → 200 |
| Clínica por slug | CP-RF14-01 | `GET /api/v1/public/clinic` con `X-Clinic-Slug` → 200 y nombre |
| Clínica desconocida | CP-RF14-02 | 404 con `clinic_not_found` |
| Host de plataforma sin clínica | CP-RF14-21 | 404 con `clinic_not_found` |
| Endpoint protegido sin sesión | CP-RF09-04 | 401 |
| Webhook con token incorrecto | CP-RF02-11 | 403 |
| CORS de origen desconocido | CP-RNF03-03 | 403 |
| Cabeceras del frontend | CP-RNF03-03 | CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy` |
| Redirección HTTPS | CP-RNF03-03 (A02) | 3xx al pedir `http://` |

Interfaz posicional:

```bash
Desarrollo/deploy/smoke-test.sh \
  https://api.agendapro.co \
  https://agendapro.co \
  "/tmp/smoke-$(date +%Y%m%dT%H%M%S).txt"
```

También se aceptan las banderas `--profile`, `--api`, `--web`, `--clinic-slug`,
`--platform-host` y `--report`. En local se usa `--profile local`, que omite las
comprobaciones que dependen del build de producción (cabeceras, HTTPS y host de
plataforma sin clínica).

### Lo que el script no puede probar

- Inicio de sesión real con MFA de un usuario del equipo.
- Reserva completa con un teléfono del equipo y el mensaje de WhatsApp real.
- Recordatorio de las 18:00 con la API real de Meta.
- Embedded Signup (fuera del alcance de esta evidencia).

### Plantilla de resultados

| Fecha | Ambiente | Commit | Resultado | Evidencia |
| --- | --- | --- | --- | --- |
| | | | | |

## Puntos abiertos

- Confirmar en Billing el plan de la cuenta y los créditos disponibles antes
  de crear recursos. La elegibilidad de la instancia no verifica el plan.
- Validar el stack y el humo en la región cuando el despliegue esté autorizado.

## Anexo — Alternativas evaluadas

**Oracle Cloud Always Free:** se descartó porque no hubo capacidad para
`VM.Standard.A1.Flex` en la región evaluada.

### Azure for Students

Azure for Students fue la primera opción, pero **no fue posible activar la
suscripción**, por lo que no se eligió. El diseño de Azure era
equivalente: una VM Linux **B1s** con Docker y **Azure Database for PostgreSQL
Flexible Server** (Burstable **B1MS**, PostgreSQL 16 o superior), ambos cubiertos
por el plan de estudiantes (100 USD por 12 meses, 750 horas de VM B1s y 750 horas
de PostgreSQL B1MS con 32 GB de datos y 32 GB de copia;
[azure.microsoft.com/free/students](https://azure.microsoft.com/en-us/free/students/)).

Pasos que se conservan como referencia por si la suscripción se activa más
adelante:

```bash
az group create --name agendapro --location eastus2

az vm create \
  --resource-group agendapro \
  --name agendapro-api \
  --image Ubuntu2204 \
  --size Standard_B1s \
  --admin-username azureuser \
  --generate-ssh-keys \
  --public-ip-sku Standard

az vm open-port --resource-group agendapro --name agendapro-api --port 80 --priority 1001
az vm open-port --resource-group agendapro --name agendapro-api --port 443 --priority 1002

az postgres flexible-server create \
  --resource-group agendapro \
  --name agendapro-pg \
  --location eastus2 \
  --tier Burstable \
  --sku-name Standard_B1ms \
  --version 16 \
  --storage-size 32 \
  --admin-user agendapro_owner \
  --admin-password "$PG_ADMIN_PASSWORD" \
  --public-access "$VM_IP"
```

En Azure, el administrador es miembro de `azure_pg_admin`, un pseudo-superusuario
restringido; por eso había que comprobar que `create-roles.sql` pudiera crear los
roles con y sin `BYPASSRLS`
([seguridad de Azure PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/security/security-access-control)).
Ese es justamente el tipo de restricción que EC2 evita al correr PostgreSQL en
nuestro propio contenedor. Los pasos de imagen, variables, compose, Caddy,
backups y corte de Vercel/Meta son los mismos que en la sección principal, con
`db` sustituido por el FQDN de Azure y `sslmode=verify-full` en la URL JDBC.
