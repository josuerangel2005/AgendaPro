# Backend — AgendaPro

API multiclínica de agendamiento odontológico y recordatorios por WhatsApp. La [primera clínica](src/main/resources/db/migration/V10__clinics.sql) es Centro Odontológico Villadent. PostgreSQL aísla los datos mediante [RLS](src/main/resources/db/migration/V12__row_level_security.sql).

**Stack:** Java 21 · Spring Boot 4.1.2 · JPA (Hibernate) · Flyway · Spring Security (OAuth2 Resource Server) · PostgreSQL · Gradle 9.8.1 ([configuración de Gradle](build.gradle))

> **Nota sobre la versión:** `build.gradle` usa la versión estable `4.1.2`, publicada en Maven Central; los repositorios de snapshots fueron eliminados.

---

## Requisitos

- **Docker** con Docker Compose: la única herramienta obligatoria, porque el contenedor trae el JDK 21 y Gradle.
- **JDK 21** solo si prefieres compilar en tu propia máquina (ver «Alternativa», más abajo).

## Entorno de desarrollo

El compose levanta **la base de datos y la API**, igual que el del frontend: un solo comando.

```bash
cd Desarrollo/backend
docker compose up -d
```

- API en <http://localhost:8080> — `/actuator/health` y `/api/v1/public/**` responden sin sesión; las operaciones protegidas exigen un JWT (`401` sin token, `403` con el rol equivocado).
- PostgreSQL en `localhost:5434`. Si ese puerto ya está ocupado por otro proyecto, se cambia al arrancar: `DB_HOST_PORT=5435 docker compose up -d`.
- La API arranca con el perfil `demo`: trae los odontólogos, procedimientos, horarios y usuarios de prueba (ver «Datos de demostración»). Para arrancarla sin esos datos: `SPRING_PROFILES_ACTIVE=default docker compose up -d`.
- Las credenciales de WhatsApp por clínica se cifran con `APP_CREDENTIALS_KEY`: sin ella la API arranca, pero leer o guardar credenciales falla. Agrégala al archivo `.env` de `Desarrollo/backend` (ver «Recordatorios y enlace de gestión»).

La **primera vez tarda unos minutos**: dentro del contenedor se descargan las dependencias de Spring. Quedan guardadas en el volumen `gradle-cache`, así que los siguientes arranques son de segundos (medido: 16 s desde `docker compose up -d` hasta la aplicación lista). Para seguirlo mientras tanto:

```bash
docker compose logs -f app
```

### Recarga en caliente

El contenedor deja `./gradlew -t classes` recompilando en segundo plano, y `spring-boot-devtools` reinicia el contexto cuando cambian las clases. Guardas un `.java` y la aplicación se reinicia sola, sin reiniciar contenedores: medido en este entorno, `Restarting due to 1 class path change` y arranque en **0.374 s**, más unos segundos de recompilación.

### Base de datos

| Dato               | Valor                                      |
| ------------------ | ------------------------------------------ |
| Base de datos      | `villadent`                                |
| Dueño del esquema  | `villadent` / `villadent` (solo Flyway)    |
| Rol de la aplicación | `agendapro_app` / `dev-app-password`     |
| Rol de plataforma  | `agendapro_platform` / `dev-platform-password` |
| Puerto en el host  | `5434`                                     |

Los dos roles de ejecución los crea `scripts/db/dev-roles.sql` al inicializar el volumen; el detalle está en [Roles de base de datos y RLS](#roles-de-base-de-datos-y-rls).

El puerto no es el 5432 por una razón concreta: **el 5432 y el 5433 de esta máquina ya los ocupan otros proyectos locales**, así que este entorno usa uno libre para no chocar con ellos.

Dentro de la red de compose la aplicación se conecta a `postgres:5432`, no al puerto del host; por eso el compose define `DB_URL`. Es el mismo mecanismo que usaría un despliegue real.

Apagar: `docker compose down` (conserva datos y caché de Gradle). Borrar además ambos: `docker compose down -v`.

### Roles de base de datos y RLS

La aplicación nunca se conecta como dueña del esquema. Desde la migración `V12__row_level_security.sql` cada tabla con `id_clinica` tiene **row level security habilitada y forzada**, así que el filtro por clínica lo aplica PostgreSQL y no solo el código Java. Eso exige tres conexiones distintas:

| Rol | Para qué | Atributos |
| --- | --- | --- |
| `agendapro_app` | Toda la aplicación (`spring.datasource.*`) | Sin `BYPASSRLS`: solo ve la clínica fijada en la conexión |
| `agendapro_platform` | Administración de plataforma, login de plataforma, conteo de códigos por IP y búsqueda de la cita del enlace de gestión (`spring.datasource.platform.*`) | `BYPASSRLS`: ve todas las clínicas |
| Dueño del esquema (`villadent` en desarrollo) | Solo Flyway (`spring.flyway.*`) | Dueño de las tablas; por eso puede migrar |

La aplicación fija la clínica con `set_config('app.clinic_id', …)` al tomar cada conexión. Si una petición llega sin clínica, el valor queda vacío y las políticas devuelven **cero filas** en lugar de leer otra clínica.

**Desarrollo local.** El compose monta `scripts/db/dev-roles.sql` como script de inicialización de PostgreSQL, así que crea los dos roles con contraseñas de desarrollo. Los scripts de inicialización solo corren con el volumen vacío: después de actualizar hay que ejecutar una vez `docker compose down -v` (borra la base local).

**Base compartida o PostgreSQL gestionado.** Los roles se crean con el script de operación, nunca desde Flyway:

```bash
psql "$DATABASE_URL" \
  -v app_password='<contraseña-de-la-app>' \
  -v platform_password='<contraseña-de-plataforma>' \
  -f scripts/db/create-roles.sql
```

Es idempotente: volver a ejecutarlo rota las contraseñas y vuelve a aplicar los permisos, incluidas las tablas que Flyway cree después (por los `ALTER DEFAULT PRIVILEGES`). Además revoca del rol de aplicación la escritura sobre `flyway_schema_history` y `roles`.

**Requisitos del dueño que ejecuta el script.** PostgreSQL solo permite cambiar un atributo de rol a quien lo posee. Por eso:

- Un **superusuario** puede ejecutarlo tal cual.
- Un dueño **no superusuario** debe tener `CREATEROLE` y `BYPASSRLS` (por ejemplo `CREATE ROLE deployer LOGIN CREATEROLE BYPASSRLS`). En ese caso el script omite `SUPERUSER`/`CREATEDB`/`REPLICATION`, porque tocar esos atributos fallaría con `permission denied`; un rol recién creado ya nace con `NOSUPERUSER NOCREATEDB NOREPLICATION`.
- **PostgreSQL gestionado (RDS, Cloud SQL…):** si el dueño no puede tener `BYPASSRLS`, ejecuta el script como un rol que sí lo tenga (el panel o el soporte del proveedor pueden otorgarlo). Sin `BYPASSRLS` el rol de plataforma no podría saltarse RLS y los procesos de plataforma no verían ninguna fila; el script falla con un mensaje explícito en vez de crear un rol roto.

**Verificación al arrancar.** Si `app.datasource.require-rls-roles` está activo (lo está por defecto), la aplicación comprueba los dos pools antes de servir tráfico y no arranca si no cumplen el modelo: el rol de aplicación debe ser distinto de `SUPERUSER` y sin `BYPASSRLS`, y el de plataforma debe tener `BYPASSRLS` o ser `SUPERUSER`. El mensaje de error nombra las variables (`DB_USER`/`DB_PASSWORD` o `PLATFORM_DB_USER`/`PLATFORM_DB_PASSWORD`). Solo una prueba puede desactivarlo.

Después hay que definir las variables de entorno del despliegue:

| Variable | Uso |
| --- | --- |
| `DB_USER` / `DB_PASSWORD` | Rol `agendapro_app` |
| `DB_OWNER_USER` / `DB_OWNER_PASSWORD` | Dueño del esquema, solo para Flyway |
| `PLATFORM_DB_USER` / `PLATFORM_DB_PASSWORD` | Rol `agendapro_platform` |
| `FLYWAY_URL` / `PLATFORM_DB_URL` | Opcionales; por defecto toman `DB_URL` |

### Configuración por entorno

| Variable | Propiedad | Uso |
| --- | --- | --- |
| `APP_CREDENTIALS_KEY` | `app.credentials-key` | Clave AES-GCM con la que se cifran las credenciales de WhatsApp y el secreto del buzón de correo por clínica. Sin ella la API arranca, pero leer o guardar credenciales falla nombrando la variable. Cada entorno usa su propio valor aleatorio largo. |
| `APP_PLATFORM_DOMAIN` | `app.platform.domain` | Dominio de plataforma: sufijo de los hosts `{slug}.{dominio}` de cada clínica. También alimenta los orígenes CORS. |
| `APP_PLATFORM_ADMIN_DOMAIN` | `app.platform.admin-domain` | Host donde entra el administrador de plataforma (por defecto `admin.{dominio}`). |
| `APP_PLATFORM_RESERVED_HOSTS` | `app.platform.reserved-hosts` | Hosts reservados, separados por comas, que nunca pueden registrarse como dominio personalizado de una clínica ni se resuelven como dominio propio de una clínica. Consulta el valor del entorno en [la configuración de la aplicación](src/main/resources/application.properties). |
| `APP_DEFAULT_CLINIC_SLUG` | `app.tenancy.default-slug` | Clínica que resuelve una petición pública sin `X-Clinic-Slug` ni `X-Clinic-Host` y con un `Host` desconocido (reescritura de Vercel, `api:8080` en e2e). **Debe quedar vacío antes de que una segunda clínica entre en producción**: si no, esas peticiones seguirían cayendo en Villadent. |
| `APP_EMAIL_VERIFICATION_URL` | `app.email.verification-url` | Solo para desarrollo y e2e: fuerza la página que confirma el correo del personal (`?token=...` lo agrega el backend). Por defecto `http://localhost:4200/verificar-correo`. Con el perfil `production` o `prod` se **ignora** y el enlace usa el host de la clínica de la cuenta (su dominio verificado o `{slug}.{dominio de plataforma}`), para que el correo de una clínica nunca apunte al sitio de otra. |
| `APP_EMAIL_PLATFORM_HOST` | `app.email.platform.host` | Servidor SMTP de la cuenta de la plataforma (el «SaaS»). Por defecto `smtp.gmail.com`. |
| `APP_EMAIL_PLATFORM_PORT` | `app.email.platform.port` | Puerto de envío de esa cuenta. Por defecto `587` (STARTTLS). |
| `APP_EMAIL_PLATFORM_USER` | `app.email.platform.user` | Usuario (la cuenta) del buzón de la plataforma. **Vacío por defecto**: sin usuario no hay buzón de plataforma. |
| `APP_EMAIL_PLATFORM_PASSWORD` | `app.email.platform.password` | Contraseña **de aplicación** de esa cuenta. **Vacía por defecto**: sin contraseña no hay buzón de plataforma. |
| `APP_EMAIL_PLATFORM_SENDER` | `app.email.platform.sender` | Remitente que aparece en el `From`. Vacío por defecto: se usa el usuario. |
| `APP_EMAIL_PLATFORM_SENDER_NAME` | `app.email.platform.sender-name` | Nombre visible del remitente. Por defecto `AgendaPro`. |
| `APP_MANAGE_LINK_BASE` | `app.manage-link-base` | Solo para desarrollo y e2e: fuerza la base del enlace de gestión hacia el frontend local. Con el perfil `production` o `prod` activo se **ignora**: el enlace usa siempre el host de la clínica (su dominio verificado o `{slug}.{dominio de plataforma}`), para que el recordatorio de una clínica nunca apunte al host de otra. |
| `DB_URL` / `DB_USER` / `DB_PASSWORD` | `spring.datasource.*` | Pool de la aplicación (`agendapro_app`), con RLS. |
| `PLATFORM_DB_URL` / `PLATFORM_DB_USER` / `PLATFORM_DB_PASSWORD` | `spring.datasource.platform.*` | Pool de plataforma (`agendapro_platform`, `BYPASSRLS`): provisión de clínicas, login de plataforma y las consultas que no pueden filtrarse por clínica. |
| `APP_WHATSAPP_API_URL` | `app.whatsapp.api-url` | Base de la API de Meta. |
| `APP_WHATSAPP_APP_SECRET`, `APP_WHATSAPP_WEBHOOK_VERIFY_TOKEN` | `app.whatsapp.*` | Firma y verificación del webhook. |
| `META_APP_ID`, `META_CONFIG_ID`, `META_GRAPH_VERSION` | `app.whatsapp.app-id`, `app.whatsapp.config-id`, `app.whatsapp.graph-version` | Embedded Signup: app y configuración públicas que devuelve la intención; la versión de Graph por defecto es `v23.0`. El secreto de la app sigue en `APP_WHATSAPP_APP_SECRET`. |

**Credenciales de WhatsApp por clínica.** El número emisor, el token, las dos plantillas y el idioma de plantilla **no** son variables de entorno: viven cifrados en `credenciales_whatsapp` y se administran con `PUT /api/v1/platform/clinics/{id}/whatsapp`. Los dos emisores (recordatorio y verificación) piden las credenciales de la clínica del trabajo en curso en cada envío, así que un token o una plantilla nuevos se usan sin reiniciar. `APP_WHATSAPP_API_URL`, `APP_WHATSAPP_APP_SECRET`, `APP_WHATSAPP_WEBHOOK_VERIFY_TOKEN` y `META_APP_ID`/`META_CONFIG_ID`/`META_GRAPH_VERSION` sí siguen siendo de plataforma: son la API de Meta y el webhook, no una cuenta de una clínica. La conexión automática (Embedded Signup v4) crea intenciones en `POST /api/v1/clinic/whatsapp/embedded-signup-intents` y su equivalente `/api/v1/platform/clinics/{id}/whatsapp/embedded-signup-intents`; el `PUT .../whatsapp` manual sigue siendo el respaldo.

**Perfil de producción.** El despliegue **debe** arrancar con `SPRING_PROFILES_ACTIVE=production` (o `prod`). Ese perfil solo cambia una decisión: `APP_MANAGE_LINK_BASE` se ignora y el enlace de gestión de cada recordatorio se arma con el host de su propia clínica, porque una base fija mandaría a todos los pacientes al host de una sola clínica. Desarrollo, `demo` y `e2e` conservan la sobreescritura, de modo que el enlace local del `docker-compose.yml` y el de `Desarrollo/e2e` no cambian.

**Buzón local de desarrollo.** Sin un buzón configurado, la API no crea cuentas pendientes: la regla antilockout las deja verificadas. Para ejercer el módulo de verificación de correo sin una cuenta real, arranca el buzón desechable de Mailpit:

```bash
docker compose -f docker-compose.yml -f docker-compose.mail.yml up -d --build
```

La interfaz del buzón queda en `http://localhost:8025` y todo correo de la API cae ahí. El override fuerza `APP_EMAIL_PLATFORM_*` hacia Mailpit (con el STARTTLS obligatorio y su certificado de un solo uso) y nunca usa las credenciales reales del `.env`.

**Bootstrap del personal** (solo la primera vez, con `app.bootstrap-admin.enabled=true`): `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` crean el primer auxiliar de la clínica 1; `BOOTSTRAP_PLATFORM_EMAIL`, `BOOTSTRAP_PLATFORM_PASSWORD` y `BOOTSTRAP_PLATFORM_NAME` crean el administrador de plataforma. Después se dejan vacías: las clínicas nuevas y sus primeros auxiliares se crean desde `POST /api/v1/platform/clinics`.

**Perfil `demo`**: es solo para desarrollo y demostración; **nunca** debe activarse en producción. `app.demo.clinic-slugs` (variable `APP_DEMO_CLINIC_SLUGS`) es la lista separada por comas de las clínicas que reciben los datos y las credenciales falsas; su valor por defecto es `demo`, y un slug inexistente o inactivo se omite con un aviso. Con `APP_CREDENTIALS_KEY` y `app.demo.whatsapp-token` (por ejemplo `APP_DEMO_WHATSAPP_TOKEN`) el sembrado crea credenciales falsas de WhatsApp solo para esas clínicas. Son datos ficticios; sin token no se crea ninguna credencial.

**Buzón de correo por clínica.** El host, el puerto, el usuario, la contraseña de aplicación y el remitente **no** son variables de entorno: viven cifrados en `credenciales_correo` y se administran con `PUT /api/v1/platform/clinics/{id}/email`. Se guarda una contraseña de aplicación del proveedor, nunca la del usuario. El correo se usa hoy para identidad (verificar direcciones y segundo factor); los recordatorios de citas siguen saliendo por WhatsApp. `spring-boot-starter-mail` está en el proyecto pero `MailSenderAutoConfiguration` está excluida a propósito: no hay un remitente global, cada envío construye el suyo con el buzón efectivo de su clínica.

**Buzón de la plataforma (el «SaaS»).** Es la cuenta desde la que se escribe cuando la clínica todavía no tiene buzón propio: el caso del primer auxiliar de una clínica recién creada desde el panel de administrador. Se configura solo con variables de entorno — `APP_EMAIL_PLATFORM_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_SENDER`, `_SENDER_NAME` — y se considera configurado **solo si hay usuario y contraseña**; sin ellos no hay buzón de plataforma y no se envía nada. La contraseña debe ser **de aplicación**, no la de la cuenta: Gmail exige tener activada la verificación en dos pasos para poder crearla. Nunca se escribe en el repositorio ni se imprime (el `toString` del buzón la enmascara).

**Regla del buzón efectivo**, en un solo sitio (`EffectiveMailbox`): el buzón de la clínica si está activo; si no, el de la plataforma si está configurado; si no hay ninguno, no hay buzón. La usan los dos consumidores: el puerto `ClinicMailbox` (que decide si una cuenta nace pendiente) y el emisor del enlace de verificación.

**Propiedades reemplazadas (especificación §5.8).** El token, `phone-number-id`, `business-number`, `template-name` y `verification-template-name` de `app.whatsapp.*` ya **no** existen: la configuración de WhatsApp vive solo en `credenciales_whatsapp` (cifrada) y los emisores de recordatorio y de verificación la leen por clínica en cada envío. Las variables antiguas ya no se leen. De `app.whatsapp.*` quedan `api-url`, `app-secret`, `webhook-verify-token`, `app-id`, `config-id` y `graph-version`: los tres primeros son infraestructura/secreto y los tres últimos son públicos (el secreto nunca se expone). `app.manage-link-base` pasó de ser obligatorio a una sobreescritura de desarrollo. `app.cors.allowed-origin` ya **no** existe: los orígenes permitidos son el dominio de plataforma, sus subdominios, `http://localhost:*` para desarrollo y los dominios verificados de `dominios_clinica`, que se consultan en cada petición CORS, así que un dominio recién verificado se acepta sin reiniciar la aplicación.

### Alternativa: la aplicación en tu máquina

Si prefieres no esperar la descarga inicial dentro del contenedor, levanta solo la base y compila con tu propio JDK:

```bash
docker compose up -d postgres
./gradlew bootRun
```

Los valores por defecto de [`application.properties`](src/main/resources/application.properties) ya apuntan a `localhost:5434` y usan `agendapro_app`/`agendapro_platform` (creados por el compose), con `villadent` como dueño de Flyway, así que no hay que configurar nada y RLS no queda desactivada por accidente. Para apuntar a otra base (por ejemplo un PostgreSQL gestionado) se sobreescriben con variables de entorno:

```bash
DB_URL=jdbc:postgresql://host:5432/base \
DB_USER=agendapro_app DB_PASSWORD=... \
DB_OWNER_USER="$USUARIO_MIGRACIONES" DB_OWNER_PASSWORD=... \
PLATFORM_DB_USER=agendapro_platform PLATFORM_DB_PASSWORD=... \
./gradlew bootRun
```

En este modo la recarga en caliente necesita la segunda terminal (`./gradlew -t classes`) o la compilación automática de IntelliJ, porque `bootRun` por sí solo no recompila al guardar.

**No uses las dos formas a la vez**: ambas publican el puerto 8080.

### Clínica por defecto detrás de un proxy

Vercel reenvía las solicitudes de `/api` según [sus reglas de reescritura](../frontend/vercel.json). Si el proxy no conserva un host de clínica, el frontend puede identificarla mediante las cabeceras de resolución.

`app.tenancy.default-slug` (`APP_DEFAULT_CLINIC_SLUG`, por defecto `villadent`) resuelve esa petición pública con la clínica por defecto. Solo aplica cuando **no** llega ninguna cabecera de clínica y el `Host` no es un dominio registrado ni un `<label>.<app.platform.domain>`. Una cabecera de clínica desconocida o un subdominio de plataforma desconocido devuelve 404 `clinic_not_found`. Un valor vacío desactiva el fallback.

### Inicio de sesión del administrador de plataforma

El personal de una clínica entra por el host de su clínica y el administrador de plataforma entra por el host de la plataforma (especificación §5.3). El backend distingue los dos casos al resolver la clínica del `POST /api/v1/auth/login`:

1. Si llega `X-Clinic-Slug`, se usa esa clínica (y si no existe o está inactiva, responde 404 `clinic_not_found`).
2. Si no llega un slug pero llega `X-Clinic-Host`, se busca el dominio propio verificado exacto. Si no coincide (incluido un `www.` no verificado por separado), responde 404 sin usar la clínica por defecto.
3. Si el `Host` es `app.platform.domain` o `app.platform.admin-domain`, la petición queda sin clínica y solo puede autenticarse una cuenta `PLATAFORMA`.
4. Si el `Host` corresponde a una clínica registrada, se usa esa clínica.
5. Si no hay `Host` útil (`localhost`, host de bucle o desconocido), se toma la clínica de desarrollo (`villadent`) pero se sigue aceptando una cuenta de plataforma, para que ambos tipos de usuario puedan entrar en local.

Las consecuencias son las buscadas: una cuenta de plataforma no puede entrar en el host de una clínica y el personal de una clínica no puede entrar en el host de la plataforma.

| Variable | Uso |
| --- | --- |
| `APP_PLATFORM_DOMAIN` | Dominio de la plataforma publicado por `GET /api/v1/public/platform` |
| `APP_PLATFORM_ADMIN_DOMAIN` | Host del panel (por defecto `admin.<dominio>`) |

### Primer usuario y JWT

La primera cuenta de auxiliar se crea al arrancar. Define `CLAVE_LOCAL` con una contraseña de desarrollo de al menos 12 caracteres y ejecuta:

```bash
BOOTSTRAP_ADMIN_EMAIL=auxiliar@example.test \
BOOTSTRAP_ADMIN_PASSWORD="$CLAVE_LOCAL" \
BOOTSTRAP_ADMIN_NAME='Ana María Rueda' \
./gradlew bootRun
```

- La cuenta solo se crea si **no existe ningún `AUXILIAR` activo**; si el correo ya existe, nunca se le cambia la contraseña.
- Sin `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` el arranque no falla: avisa y no crea nada.
- Una contraseña de menos de 12 caracteres detiene el arranque con un error claro.
- La contraseña se guarda como hash BCrypt y nunca se escribe en los logs.
- `app.bootstrap-admin.enabled=false` desactiva el mecanismo (las pruebas de integración lo usan).

El login es `POST /api/v1/auth/login` con `{"email":"...","password":"..."}`. Devuelve un JWT HS256 de 8 horas firmado con `JWT_SECRET` (mínimo 32 bytes). En desarrollo hay un secreto por defecto; en cualquier otro entorno hay que definirlo.

### Datos de demostración

Con el perfil `demo` se cargan los mismos odontólogos, horarios (08:00–12:00 y 14:00–18:00, lunes a sábado), procedimientos y usuarios del prototipo Angular. El sembrado usa los casos de uso, no SQL, y es idempotente: se puede arrancar varias veces sin duplicar datos. Solo existe en este perfil, que es **solo para desarrollo y demostración: nunca debe activarse en producción**.

El sembrado afecta solo a las clínicas listadas en `app.demo.clinic-slugs` (variable `APP_DEMO_CLINIC_SLUGS`), separadas por comas. El valor por defecto es `demo`; un slug que no exista o esté inactivo se omite con un aviso en el log. El `docker-compose.yml` de desarrollo pasa `APP_DEMO_CLINIC_SLUGS=demo,villadent` para conservar los dos sitios locales; con `./gradlew bootRun` hay que exportarla igual. Ese valor nunca va en un archivo de propiedades, para que un despliegue con el perfil `demo` por error no siembre una clínica real.

**Citas de ejemplo.** Para que la agenda y los reportes no arranquen vacíos, el perfil también crea 48 citas: la semana de ejemplo del prototipo (16 citas de lunes a sábado), repetida en la semana anterior, la actual y la siguiente, contadas desde el día en que arranca el backend.

- Las pasadas quedan atendidas, salvo las que la semana marca como inasistencia o cancelación. Desde hoy en adelante quedan pendientes, confirmadas, reprogramadas o canceladas.
- Cada cita tiene su propio paciente ficticio, con un teléfono `3XX 555 XXXX`.
- **No se programa ningún recordatorio:** nunca se envía nada a un teléfono de demostración.
- **Solo se crean si la base no tiene ninguna cita.** Para volver a generarlas con fechas actuales, hay que vaciar la base de desarrollo: `docker compose down -v` (borra todos los datos locales) y `docker compose up -d`.

```bash
SPRING_PROFILES_ACTIVE=demo ./gradlew bootRun
```

Las cuentas de demostración se definen en los [sembradores del backend](src/main/java/co/edu/unipamplona/villadent/).

### Pruebas

```bash
./gradlew test
```

Las pruebas de integración levantan su **propio** PostgreSQL con Testcontainers (no usan el de `docker-compose.yml`), así que necesitan Docker, pero no tener la base de desarrollo arriba. La versión de PostgreSQL está fijada igual en ambos lados para que desarrollo y pruebas no se separen.

### Endpoints principales

| Método | Ruta | Acceso |
| --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Público; primer paso, responde el token o el desafío del segundo factor |
| `POST` | `/api/v1/auth/login/mfa` | Público; segundo paso, canjea el desafío y el código por el token |
| `POST` | `/api/v1/auth/mfa/enroll` | Cualquier rol del personal; configura el segundo factor y entrega los diez códigos de recuperación |
| `POST` | `/api/v1/auth/mfa/activate` | Cualquier rol del personal; activa el factor con un código válido |
| `DELETE` | `/api/v1/auth/mfa` | Cualquier rol del personal; desactiva el propio factor con un código |
| `POST` | `/api/v1/auth/verify-email` | Público; confirma el correo del personal con el token del enlace |
| `POST` | `/api/v1/staff/{id}/verify-email` | `AUXILIAR`; reenvía el enlace de verificación de un usuario de su clínica |
| `POST` | `/api/v1/staff/{id}/mfa/reset` | `AUXILIAR`; borra el segundo factor de un usuario de su clínica |
| `POST` | `/api/v1/platform/clinics/{id}/staff/{userId}/mfa/reset` | `PLATAFORMA`; borra el segundo factor de un usuario de cualquier clínica |
| `POST` | `/api/v1/auth/password/forgot` | Público; pide el enlace de restablecimiento. Siempre `202`, exista o no la cuenta |
| `POST` | `/api/v1/auth/password/reset` | Público; consume el enlace y fija la contraseña nueva |
| `PUT` | `/api/v1/auth/password` | Cualquier rol del personal; cambia la propia contraseña con la sesión abierta |
| `POST` | `/api/v1/auth/password/code` | Cualquier rol del personal; envía por correo un código de seis dígitos para cambiar la propia contraseña |
| `POST` | `/api/v1/auth/password/code/confirm` | Cualquier rol del personal; consume el código y fija la contraseña nueva |
| `GET` | `/api/v1/platform/clinics/{id}/staff` | `PLATAFORMA`; lista el personal de la clínica |
| `POST` | `/api/v1/platform/clinics/{id}/staff/{userId}/password/reset` | `PLATAFORMA`; entrega una contraseña temporal de un usuario de esa clínica |
| `GET` | `/api/v1/public/dentists` | Público, solo activos |
| `GET` | `/api/v1/public/assistants` | Público, solo activas; nombre, cargo, foto y descripción para «Nuestro equipo» |
| `GET` | `/api/v1/public/procedures` | Público, solo activos |
| `GET` | `/api/v1/public/availability?dentistId=&date=&procedureId=` | Público; devuelve solo franjas libres |
| `POST` | `/api/v1/public/phone-verifications` | Público; inicia la verificación y devuelve el código y el enlace `wa.me` |
| `POST` | `/api/v1/public/phone-verifications/{verificationId}/token` | Público; entrega el token cuando el mensaje de WhatsApp ya verificó el celular |
| `GET/POST` | `/api/v1/public/whatsapp/webhook` | Público; handshake y webhook de entrada de Meta |
| `POST` | `/api/v1/public/appointments` | Público; agenda una cita con la duración del procedimiento. Exige `verificationToken` |
| `GET` | `/api/v1/public/appointments/manage/{token}` | Público; enlace personal del paciente, solo citas futuras y activas |
| `POST` | `/api/v1/public/appointments/manage/{token}/confirm` | Público; confirma la cita |
| `POST` | `/api/v1/public/appointments/manage/{token}/cancel` | Público; cancela y libera la franja |
| `POST` | `/api/v1/public/appointments/manage/{token}/reschedule` | Público; reprograma a otra franja libre |
| `GET` | `/api/v1/appointments?date=&dentistId=` | `AUXILIAR` y `ODONTOLOGO`; el odontólogo solo ve su propia agenda |
| `GET` | `/api/v1/appointments/availability?dentistId=&date=&procedureId=` | `AUXILIAR` y `ODONTOLOGO`; las franjas libres de la agenda, sin el cupo por IP del endpoint público |
| `POST` | `/api/v1/appointments` | `AUXILIAR`; registra una cita manual |
| `GET/POST/PATCH` | `/api/v1/users/**` | `AUXILIAR`; lectura también para `ODONTOLOGO` |
| `GET/POST/PATCH` | `/api/v1/dentists/**` | `AUXILIAR`; lectura también para `ODONTOLOGO` |
| `GET` | `/api/v1/assistants/me/profile` | `AUXILIAR`; perfil propio (nombres, apellidos, cargo, foto y descripción) |
| `PUT` | `/api/v1/assistants/me/profile` | `AUXILIAR`; guarda nombres, apellidos, cargo y descripción |
| `PUT` | `/api/v1/assistants/me/photo` | `AUXILIAR`; sube la foto de perfil como `multipart/form-data`, parte `photo` |
| `GET/POST/PATCH` | `/api/v1/procedures/**` | `AUXILIAR`; lectura también para `ODONTOLOGO` |
| `GET/POST/PATCH` | `/api/v1/patients/**` | `AUXILIAR`; lectura también para `ODONTOLOGO` |
| `GET` | `/api/v1/reports?from=&to=&dentistId=` | `AUXILIAR`; reporte consolidado por rango de fechas y odontólogo opcional |
| `GET` | `/api/v1/reports/export?from=&to=&dentistId=` | `AUXILIAR`; descarga el mismo reporte en CSV |

### API de clínica y de plataforma (§6.0)

El frontend envía `X-Clinic-Slug` desde un subdominio de plataforma o `X-Clinic-Host` desde un dominio propio. Si llegan ambas, prevalece el slug. Para personal autenticado, una cabecera explícita desconocida o que selecciona una clínica distinta a la del JWT devuelve 403.

| Método | Ruta | Acceso | Notas |
| --- | --- | --- | --- |
| `GET` | `/api/v1/public/platform` | Público | Configuración pública de los dominios de plataforma y administración. |
| `GET` | `/api/v1/public/clinic` | Público | Perfil público de la clínica resuelta por `X-Clinic-Slug`, `X-Clinic-Host` o `Host`; incluye `site` con la página **publicada** (o el contenido por defecto) y nunca devuelve credenciales. Clínica desconocida o inactiva: `404` con `code=clinic_not_found`. |
| `GET` | `/api/v1/clinic/settings` | `AUXILIAR` | Perfil público de **su propia** clínica más `reminderTimes {dayBefore, sameDay}`. |
| `PUT` | `/api/v1/clinic/settings` | `AUXILIAR` | Actualiza perfil, `schedule`, `branding`, `privacyPolicy` y `reminderTimes`. El `slug` y el prefijo de cita no se editan aquí; cambiar el horario no borra citas. Entradas inválidas: `400` con mensaje en español. |
| `GET` | `/api/v1/clinic/site` | `AUXILIAR` | Borrador y página publicada de **su propia** clínica, con `draftVersion`, `hasUnpublishedChanges` y `publishedAt`. Sin página guardada devuelve el contenido por defecto. |
| `PUT` | `/api/v1/clinic/site/draft` | `AUXILIAR` | `{content, draftVersion}`; guarda el borrador. `409 SITE_DRAFT_CONFLICT` si otra persona ya guardó esa versión; `400` con el mensaje de validación en español. |
| `POST` | `/api/v1/clinic/site/publish` | `AUXILIAR` | Cuerpo opcional `{note}` (máximo 120 caracteres). Publica el borrador, guarda una copia inmutable en `sitio_clinica_version`, lo deja visible en `/api/v1/public/clinic` y registra `PUBLICAR_SITIO` en la auditoría. `400 SITE_LIMIT_EXCEEDED` si la nota excede el límite. |
| `GET` | `/api/v1/clinic/site/versions` | `AUXILIAR` | Historial de **su propia** clínica, más reciente primero (máximo 50): `{id, note, publishedAt, publishedBy}`; `publishedBy` es el nombre del autor o `null`. |
| `POST` | `/api/v1/clinic/site/versions/{id}/restore` | `AUXILIAR` | Carga esa versión como borrador e incrementa `draftVersion`; la página publicada no cambia hasta publicar. Versión desconocida o de otra clínica: `404` con `detail="No encontramos esa versión."`. |
| `POST` | `/api/v1/clinic/site/discard` | `AUXILIAR` | Descarta el borrador y lo iguala a la página publicada. |
| `POST` | `/api/v1/clinic/site/images` | `AUXILIAR` | `multipart/form-data`, parte `image`; `201 {url}`. Solo JPG, PNG o WebP de hasta 5 MB. |
| `GET` | `/api/v1/platform/clinics` | `PLATAFORMA` | Lista de clínicas (`id`, `slug`, `name`, `shortName`, `timeZone`, `countryCode`, `active`, `customDomain`). |
| `POST` | `/api/v1/platform/clinics` | `PLATAFORMA` | `201`; crea la clínica, su configuración, su horario por defecto y el primer auxiliar en una sola transacción. `409 CLINIC_SLUG_TAKEN` si el `slug` ya existe. Un rol de clínica recibe `403`; sin sesión, `401`. |
| `PATCH` | `/api/v1/platform/clinics/{id}` | `PLATAFORMA` | Acepta exactamente uno de `{active}` o `{customDomain}`. No hay borrado físico. |
| `POST` | `/api/v1/platform/clinics/{id}/domains/{domain}/release` | `PLATAFORMA` | Libera explícitamente el dominio y conserva su historial. Consulta el [ciclo de liberación y reasignación](docs/clinic-domain-release.md). |
| `PUT` | `/api/v1/platform/clinics/{id}/whatsapp` | `PLATAFORMA` | `{phoneNumberId, businessNumber, token, reminderTemplate, verificationTemplate?, templateLanguage}`; cifra el token, invalida la caché de la clínica y **nunca** devuelve el token. |
| `PUT` | `/api/v1/platform/clinics/{id}/email` | `PLATAFORMA` | `{host, port, user, secret, sender, senderName?}`; cifra la contraseña de aplicación, invalida la caché de la clínica y **nunca** devuelve el secreto. |

---

## Estructura

```
src/main/java/co/edu/unipamplona/villadent/   # Aplicación Spring Boot
src/main/resources/application.properties     # Datasource, JPA y Flyway
src/main/resources/db/migration/              # Migraciones Flyway (versionadas en git)
src/test/java/co/edu/unipamplona/villadent/   # Pruebas
```

### Migraciones

El esquema lo construye **Flyway** a partir de `src/main/resources/db/migration/`, con nombres `V1__descripcion.sql`, `V2__…`. Hibernate corre con `ddl-auto=validate`: **nunca** altera el esquema por su cuenta, solo comprueba que las entidades coincidan con lo que las migraciones crearon. Si agregas una entidad sin su migración, el arranque falla a propósito: así el esquema siempre queda versionado.

La primera migración es `V1__initial_schema.sql`: crea todas las tablas del modelo, el índice de agenda por odontólogo y fecha, y la restricción `citas_sin_cruce` que impide dobles reservas en PostgreSQL. La segunda, `V2__appointment_booking.sql`, agrega la secuencia de códigos `VD-####` y deja `token_gestion_hash` nullable hasta que el recordatorio cree el enlace de gestión. La tercera, `V3__reminder_scheduling.sql`, agrega el estado `CANCELADO`, garantiza un solo recordatorio pendiente por cita y acelera la consulta de recordatorios vencidos. La cuarta, `V4__report_index.sql`, agrega el índice por fecha que usan los reportes.

### Recordatorios y enlace de gestión

Al agendar o reprogramar, el [servicio de recordatorios](src/main/java/co/edu/unipamplona/villadent/modules/reminders/application/ScheduleReminderService.java) prepara una confirmación inmediata con su propio enlace de gestión y programa el recordatorio según la política de la clínica. Si ya pasó la hora del recordatorio, solo se envía la confirmación. Tanto la confirmación como el recordatorio llevan un enlace personal.

El mensaje sale por WhatsApp mediante un cliente detrás de una interfaz (`ReminderSender`). Cada token se genera al enviar (32 bytes aleatorios en base64url) y en la base solo se guarda su hash SHA-256. La confirmación y el recordatorio usan columnas distintas, así que el recordatorio posterior no invalida el enlace de la confirmación; un recordatorio nuevo sí reemplaza al anterior.

El número emisor, el token, la plantilla y el idioma del recordatorio salen de las credenciales de la clínica en `credenciales_whatsapp`; si la clínica no tiene credenciales o le falta la plantilla, el envío queda registrado como fallido. La tabla siguiente solo lista la configuración de plataforma y de la aplicación:

| Variable | Uso |
| --- | --- |
| `app.whatsapp.webhook-verify-token` (`APP_WHATSAPP_WEBHOOK_VERIFY_TOKEN`) | Token del handshake del webhook de Meta (ver *Verificación del celular*) |
| `app.whatsapp.app-secret` (`APP_WHATSAPP_APP_SECRET`) | App secret de Meta; firma `X-Hub-Signature-256` del webhook |
| `app.verification.client-ip-header` (`APP_VERIFICATION_CLIENT_IP_HEADER`) | Cabecera con la IP real del cliente detrás de un proxy (por ejemplo `X-Forwarded-For`); vacía usa la dirección de la conexión |
| `app.whatsapp.api-url` (`APP_WHATSAPP_API_URL`) | Base de la API; por defecto `https://graph.facebook.com/v21.0` |
| `app.cloudinary.cloud-name` (`APP_CLOUDINARY_CLOUD_NAME`) | Cloudinary cloud name |
| `app.cloudinary.api-key` (`APP_CLOUDINARY_API_KEY`) | Cloudinary API key |
| `app.cloudinary.api-secret` (`APP_CLOUDINARY_API_SECRET`) | Server-side signing secret; never expose to the frontend |
| `app.manage-link-base` (`APP_MANAGE_LINK_BASE`) | Dirección pública de la página de la cita, terminada en `/cita/`. Solo se aplica **fuera de producción**: con el perfil `production` o `prod` activo se ignora y el enlace usa el host de la clínica (su dominio verificado o, si todavía no tiene, `https://<slug>.<app.platform.domain>/cita/`), de modo que el recordatorio de la clínica B no sale con el host de la clínica A. Debe ser la misma que el prefijo del botón de la plantilla |
| `app.credentials-key` (`APP_CREDENTIALS_KEY`) | Clave con la que se cifran (AES-GCM) las credenciales de WhatsApp de cada clínica. No hay valor por defecto: sin ella la aplicación arranca, pero leer o guardar credenciales falla con un error que nombra esta variable. Cada entorno y el desarrollo local deben fijar su propia clave larga y aleatoria |
| `app.reminders.scheduler.enabled` (`APP_REMINDERS_SCHEDULER_ENABLED`) | `false` apaga el sondeo (las pruebas de integración lo apagan) |
| `app.rate-limit.enabled` (`APP_RATE_LIMIT_ENABLED`) | `true` (por defecto) aplica el freno a los públicos; `false` lo apaga por completo |
| `app.rate-limit.appointments-per-hour` (`APP_RATE_LIMIT_APPOINTMENTS_PER_HOUR`) | Reservas por IP y por hora en `POST /api/v1/public/appointments`; por defecto `10` |
| `app.rate-limit.availability-per-hour` (`APP_RATE_LIMIT_AVAILABILITY_PER_HOUR`) | Consultas por IP y por hora en `GET /api/v1/public/availability`; por defecto `120` |
| `app.rate-limit.mfa-challenge-per-minute` (`APP_RATE_LIMIT_MFA_CHALLENGE_PER_MINUTE`) | Intentos por IP y por minuto en `POST /api/v1/auth/login/mfa`; por defecto `10`. Es la familia nueva del mismo freno, con ventana de un minuto (ver «Segundo factor del personal») |
| `app.mfa.enforced` (`APP_MFA_ENFORCED`) | `false` (por defecto) deja el segundo factor como opcional; `true` lo exige a `AUXILIAR` y `PLATAFORMA` que todavía no lo tienen activo. Un factor **ya activo** se pide siempre, con el interruptor en cualquier posición |

`APP_CREDENTIALS_KEY` también es obligatoria en local: agrégala al archivo `.env` de `Desarrollo/backend` (ignorado por git) con un valor largo y aleatorio, por ejemplo `APP_CREDENTIALS_KEY=$(openssl rand -base64 32)`. Cambiarla deja ilegibles las credenciales ya cifradas, así que conserva la misma mientras dure la base de datos local.

**Las plantillas de WhatsApp** se crean y se aprueban en Meta (categoría *utility*, en el idioma configurado para la clínica). Hay dos: la de recordatorio y la de confirmación. El backend envía a cada una:

- **Cuerpo, 5 variables en este orden:** `{{1}}` nombre del paciente, `{{2}}` fecha (`26/10/2026`), `{{3}}` hora (`2:30 PM`), `{{4}}` odontólogo, `{{5}}` procedimiento. Son los mismos formatos de la vista previa del mensaje en la aplicación.
- **Un botón de enlace dinámico:** en cada plantilla se define la parte fija, por ejemplo `https://<dominio-del-frontend>/cita/{{1}}`, y el backend envía solo el código del enlace como `{{1}}`. El prefijo tiene que ser una dirección pública: con `localhost` el celular del paciente no puede abrir el enlace. La confirmación usa un token distinto al del recordatorio, así que el recordatorio no invalida el enlace ya enviado.

### Verificación del correo del personal

Las cuentas del personal son las únicas que inician sesión, así que su correo se confirma antes de permitir el ingreso: mientras el enlace no se abra, la cuenta no entra. El estado vive en la cuenta, en `usuarios.correo_verificado_en` (migración `V22__email_verification.sql`): la fecha y hora en que se demostró el correo, o `NULL` mientras siga pendiente.

La regla que evita dejar a alguien fuera del sistema: **la verificación se exige solo si hay un buzón que pueda enviar el correo**, es decir, solo si la clínica tiene un buzón activo en `credenciales_correo` o, cuando no lo tiene, el buzón de la plataforma está configurado.

| Situación de la clínica | Cuenta nueva | Qué pasa |
| --- | --- | --- |
| Con buzón activo | Nace **pendiente** (`correo_verificado_en` en `NULL`) | Se envía el enlace al crearla. `POST /api/v1/auth/login` responde `403` `EMAIL_NOT_VERIFIED` «Debes verificar tu correo antes de ingresar.» |
| Sin buzón propio, con buzón de plataforma configurado | Nace **pendiente** | El enlace sale de la cuenta de la plataforma. Es el caso del primer auxiliar de una clínica creada desde el panel: la clínica todavía no tiene buzón. |
| Sin ningún buzón | Nace **ya verificada** | No se envía nada y el login funciona desde el primer momento. La regla anti-bloqueo se mantiene. |

Esa decisión se toma en un solo punto (`EmailVerificationPolicy`, que le pregunta al puerto `ClinicMailbox`), y el login y el reenvío consultan **solo el estado de la cuenta**, nunca el buzón: retirar el buzón después no desbloquea una cuenta pendiente ni bloquea una verificada. Nacen verificadas, con el valor puesto explícitamente en su fábrica, las cuentas del arranque (`BootstrapAdminRunner`, incluido el administrador de plataforma). El primer auxiliar del alta de una clínica (`ProvisionClinicService`) ya **no** está exento: sigue la misma política, así que nace pendiente cuando hay buzón y verificado cuando no lo hay; su enlace se emite después del commit, con el token escrito bajo el inquilino de la clínica nueva.

| Método | Ruta | Acceso | Notas |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/verify-email` | Público | `{token}`; responde `200 {email, verified: true}`, deja la cuenta verificada y desde entonces el login funciona. `400` `INVALID_EMAIL_VERIFICATION_TOKEN` «El enlace de verificación venció o ya se usó. Solicita uno nuevo.» si el token caducó, ya se usó o no existe; `400` `VALIDATION_ERROR` «El enlace de verificación es obligatorio.» si falta. |
| `POST` | `/api/v1/staff/{id}/verify-email` | `AUXILIAR` | `{id}` de un usuario de **su propia** clínica; reenvía el enlace y responde `200 {email, sent: true}`. `404` `NOT_FOUND` si la cuenta no es de su clínica; `409` `EMAIL_ALREADY_VERIFIED` «El correo de este usuario ya está verificado.» |

El enlace sale por el buzón efectivo de la clínica de la cuenta (`SmtpEmailClient`): el de la clínica cuando está activo, el de la plataforma cuando la clínica no tiene — el caso del primer auxiliar de un alta — y ninguno de los dos deja un `502` `EMAIL_DELIVERY_FAILED` «La clínica no tiene un buzón de correo activo. Intenta de nuevo en unos minutos.». Asunto «Verifica tu correo» y cuerpo en español:

- **Caducidad de 24 horas y un solo uso.** El token son 32 bytes aleatorios en base64url y en `tokens_verificacion_correo` solo se guarda su hash SHA-256. La confirmación lo consume con una actualización condicional (`where usado_en is null and expira_en > now()`), así que dos peticiones simultáneas con el mismo enlace verifican una sola vez.
- **El enlace** apunta a la página de confirmación del frontend, `APP_EMAIL_VERIFICATION_URL`, con el token en la query (`?token=...`).
- **Si el envío falla**, la cuenta queda pendiente y el error se propaga: el correo sale *después* del commit de la cuenta, así que un buzón que rechaza el mensaje no borra lo que la clínica acaba de crear. La respuesta es `502` `EMAIL_DELIVERY_FAILED` «No se pudo enviar el correo. Intenta de nuevo.» y el reenvío de un `AUXILIAR` vuelve a intentarlo.

### Recuperación y cambio de contraseña

El personal puede recuperar el acceso sin depender de nadie: pide un enlace por correo, el enlace sirve una sola vez y vence en una hora, y además puede cambiar su contraseña con la sesión abierta. El administrador de plataforma conserva un respaldo: entregar una contraseña temporal que la cuenta debe cambiar antes de seguir.

| Método | Ruta | Acceso | Notas |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/password/forgot` | Público | `{email}`. Responde siempre `202 {message}` «Si el correo está registrado, te enviamos un enlace para restablecer la contraseña.», exista o no la cuenta en la clínica del host; un correo de otra clínica o inactivo no envía nada. Máximo tres correos por cuenta y hora; las peticiones extra responden igual y no envían. |
| `POST` | `/api/v1/auth/password/reset` | Público | `{token, newPassword}`; `204` y la contraseña nueva entra. `400` `INVALID_PASSWORD_RESET_TOKEN` «El enlace para restablecer la contraseña venció o ya se usó. Solicita uno nuevo.» si el enlace caducó, ya se usó o no existe; `400` `INVALID_PASSWORD` «La contraseña debe tener al menos 8 caracteres.» si no cumple la política (el enlace **no** se consume en ese caso). Emitir un enlace nuevo anula los anteriores de la cuenta. |
| `PUT` | `/api/v1/auth/password` | Cualquier rol del personal | `{currentPassword, newPassword}`; `200 {token}` (el mismo formato de token que en el login). `400` `INVALID_CURRENT_PASSWORD` «La contraseña actual no es correcta.»; sin sesión `401`; `400` `INVALID_PASSWORD` si la nueva no cumple la política. |
| `POST` | `/api/v1/auth/password/code` | Cualquier rol del personal | `{currentPassword}`; `204` y un código de seis dígitos llega al correo de la cuenta. `400` `INVALID_CURRENT_PASSWORD` «La contraseña actual no es correcta.»; `429` `PASSWORD_CHANGE_CODE_RATE_LIMITED` «Espera unos minutos antes de pedir otro código.» al superar cinco códigos por cuenta y hora; sin sesión `401`; `502` `EMAIL_DELIVERY_FAILED` si no hay buzón y el código no se guarda. |
| `POST` | `/api/v1/auth/password/code/confirm` | Cualquier rol del personal | `{code, newPassword}`; `200 {token}` (el mismo formato de token que en el login). `400` `INVALID_PASSWORD_CHANGE_CODE` «El código no es correcto o venció. Solicita uno nuevo.» si falta, ya se usó, venció o no coincide (el intento fallido queda registrado); `400` `INVALID_PASSWORD` si la nueva no cumple la política (el código no se consume); sin sesión `401`. |
| `GET` | `/api/v1/platform/clinics/{clinicId}/staff` | `PLATAFORMA` | `200` con `id`, `name`, `email`, `role` y `active` del personal de esa clínica, sin credenciales. `404` si la clínica no existe; `401` sin sesión; `403` para personal de clínica. |
| `POST` | `/api/v1/platform/clinics/{clinicId}/staff/{userId}/password/reset` | `PLATAFORMA` | `200 {temporaryPassword}`: la contraseña temporal se muestra **una sola vez** y se guarda solo su hash. Marca la cuenta como temporal: el login funciona, pero toda llamada salvo `PUT /api/v1/auth/password` responde `403` `PASSWORD_CHANGE_REQUIRED` «Debes cambiar tu contraseña temporal.» hasta que la cambie. `404` si el usuario no es de esa clínica; `401` sin sesión; `403` para `AUXILIAR` y `ODONTOLOGO`. |

Reglas del enlace, iguales a las del correo de verificación: el token son 32 bytes aleatorios en base64url, en `tokens_restablecimiento_password` solo se guarda su hash SHA-256 y la tabla lleva `id_clinica` con RLS. El consumo es una actualización condicional (un solo uso) y el correo sale después del commit de la transacción por el buzón efectivo de la clínica (`APP_EMAIL_PASSWORD_RESET_URL` apunta a la página `?token=...`). Cambiar la contraseña no toca el segundo factor: una cuenta con factor activo sigue pidiendo el desafío.

El cambio con código por correo es la alternativa al `PUT` cuando la pantalla quiere confirmar por correo: el código es de seis dígitos (uniforme entre `000000` y `999999`), vence en diez minutos, sirve una sola vez, muere al quinto intento fallido y un código nuevo anula el anterior. En `codigos_cambio_password` solo se guarda su hash BCrypt, la tabla lleva `id_clinica` con RLS (NULL para la cuenta de plataforma) y el correo sale **dentro** de la transacción: si el buzón falla, la transacción se revierte y no queda un código sin correo. Solicitar un código exige la contraseña actual, así que una sesión prestada no basta.

**Revocación de sesiones:** los JWT del personal (incluida `PLATAFORMA`) incluyen `sv`, la versión de sesión de la cuenta. Los JWT anteriores sin `sv` se interpretan como versión 0. Restablecer con el enlace, emitir una contraseña temporal o cambiar la contraseña incrementa la versión y hace que todos los JWT anteriores de esa cuenta reciban `401`, igual que un JWT vencido. Si el usuario cambia su propia contraseña, también desde la pantalla de cambio obligatorio, el cliente sustituye el JWT de la sesión actual por el `token` de la respuesta.

### Segundo factor del personal (2FA)

El personal —y solo el personal: el paciente nunca inicia sesión— puede proteger su cuenta con un segundo factor **TOTP** (aplicación autenticadora, RFC 6238: seis dígitos, paso de 30 segundos, ventana de ±1 paso). El algoritmo, HMAC-SHA1 y base32 incluidos, vive en `shared/mfa` sin dependencias nuevas y está verificado contra los vectores del RFC 4226 y del RFC 6238.

**Nadie se queda fuera del sistema.** La regla tiene dos mitades y las dos importan:

| Estado de la cuenta | `APP_MFA_ENFORCED=false` (por defecto) | `APP_MFA_ENFORCED=true` |
| --- | --- | --- |
| Factor **activo** | El login pide el desafío y el código | Igual: el desafío se pide siempre |
| Sin factor, rol `AUXILIAR` o `PLATAFORMA` | Entra como siempre | Se le pide el desafío |
| Sin factor, rol `ODONTOLOGO` | Entra como siempre | Entra como siempre: para su rol es opcional |

El interruptor nace apagado **porque la pantalla de activación del personal es de otra entrega**: mientras no exista, encenderlo dejaría a un `AUXILIAR` o a un `PLATAFORMA` sin factor en un desafío que no puede resolver (no tiene secreto que producir un código). Se enciende sin desplegar código cuando la pantalla esté publicada. Un factor ya activo, en cambio, se pide siempre: un factor que se puede saltar no es un factor. Las tres columnas del esquema son nuevas y opcionales (`usuarios.totp_secret_cifrado`, `totp_activado_en`, `totp_ultimo_paso`, migración `V23__staff_mfa.sql`), así que ninguna cuenta existente cambia de comportamiento al desplegar esto.

**El flujo, en dos pasos:**

1. `POST /api/v1/auth/login` con `{email, password}`. Sin factor que pedir, la respuesta es la de siempre: `{token, tokenType, expiresInSeconds, user, mfaRequired: false}`. Cuando hay que pedir el factor, responde `200` con **solo** `{mfaRequired: true, challenge: "<jwt>"}`: no hay token de sesión, ni `user`, ni caducidad de sesión en esa respuesta.
2. `POST /api/v1/auth/login/mfa` con `{challenge, code}`, donde `code` es el código de la aplicación **o** uno de los diez códigos de recuperación. La respuesta es la del primer paso cuando no hay factor: `{token, tokenType, expiresInSeconds, user, mfaRequired: false}`.

**El desafío** es un JWT de **5 minutos** firmado con la misma clave (`JWT_SECRET`) y el mismo emisor (`agendapro`) que el token de sesión: no hay una segunda criptografía que mantener. Lleva la cuenta, su clínica y la marca `mfa: "challenge"`, y el servidor de recursos **rechaza** esa marca: un desafío no abre ninguna ruta de la API, solo se canjea en `/api/v1/auth/login/mfa`, y muere ahí. Un desafío vencido, alterado o que no sea un desafío responde `401` `INVALID_MFA_CHALLENGE` «El paso del segundo factor venció. Ingresa de nuevo con tu correo y contraseña.».

**El secreto se guarda cifrado** (AES-GCM con `APP_CREDENTIALS_KEY`, `CredentialCipher`, el mismo de las credenciales de WhatsApp y del buzón SMTP): la columna nunca contiene el secreto en claro. Los **diez códigos de recuperación** se entregan una sola vez, en la respuesta de la configuración, y en la base solo queda su hash SHA-256; se aceptan escribiéndolos con o sin guion y en mayúsculas o minúsculas. Cada código sirve **una sola vez**, y un código de la aplicación tampoco se acepta dos veces: el paso usado queda en `usuarios.totp_ultimo_paso` mediante una actualización condicional, así que dos peticiones simultáneas con el mismo código abren una sola sesión.

| Método | Ruta | Acceso | Notas |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/login/mfa` | Público | `{challenge, code}`. `401` `INVALID_MFA_CODE` «El código no es válido o ya venció.» si el código es incorrecto, ya se usó o el factor dejó de estar activo; `401` `INVALID_MFA_CHALLENGE` si el desafío venció o fue manipulado; `400` `VALIDATION_ERROR` «El código es obligatorio.» / «El paso del segundo factor es obligatorio.»; `429` `RATE_LIMITED` al superar el cupo |
| `POST` | `/api/v1/auth/mfa/enroll` | Cualquier rol del personal | Sin cuerpo. Responde `{secret, otpauthUrl, recoveryCodes: [...10...]}`. No activa nada: el factor solo existe cuando se prueba un código. `409` `MFA_ALREADY_ACTIVE` «El segundo factor ya está activo. Desactívalo antes de configurarlo de nuevo.» |
| `POST` | `/api/v1/auth/mfa/activate` | Cualquier rol del personal | `{code}`. Activa solo con un código válido y responde `{active: true}`; si no, `400` `INVALID_MFA_CODE` y **nada** queda activo. `409` `MFA_NOT_ENROLLED` si no hay nada configurado |
| `DELETE` | `/api/v1/auth/mfa` | Cualquier rol del personal | `{code}`, de la aplicación o de recuperación. `204` al desactivar; `400` `INVALID_MFA_CODE` si el código no sirve; `409` `MFA_NOT_ACTIVE` si no había factor. Borra secreto, activación y códigos de recuperación pendientes |
| `POST` | `/api/v1/staff/{id}/mfa/reset` | `AUXILIAR` | `204`; borra el factor de un usuario de **su** clínica (el suyo incluido). `404` si la cuenta no es de su clínica; un `ODONTOLOGO` recibe `403` |
| `POST` | `/api/v1/platform/clinics/{id}/staff/{userId}/mfa/reset` | `PLATAFORMA` | `204`; borra el factor de un usuario de cualquier clínica, con la clínica en la ruta. `404` si el usuario no es de esa clínica |

`otpauthUrl` viene lista para dibujar el QR (`otpauth://totp/AgendaPro:{correo}?secret=...&issuer=AgendaPro&algorithm=SHA1&digits=6&period=30`).

**Anti fuerza bruta.** `/api/v1/auth/login/mfa` es la familia nueva del freno que ya existe (`shared/ratelimit`, el mismo contador en memoria, no un contador duplicado): **10 intentos por IP y por minuto** (`APP_RATE_LIMIT_MFA_CHALLENGE_PER_MINUTE`), con su ventana de un minuto y su propio contador, independiente del de reservas y disponibilidad y del login con contraseña. Al superarlo responde `429` `RATE_LIMITED` con `Retry-After`, igual que las otras dos familias. `app.rate-limit.enabled=false` apaga las tres.

**Pendiente de esta entrega:** el segundo canal de respaldo por **correo** (enviar el código por el buzón de la clínica cuando se pierde el teléfono) queda fuera; el respaldo de hoy son los diez códigos de recuperación y los dos reinicios de arriba. Tampoco hay reinicio del factor de un administrador de plataforma por otro administrador: las dos rutas de reinicio son para cuentas de clínica.

### Lo que la pantalla del personal debe construir

Esta entrega es el contrato y la API; la pantalla es de la otra entrega. Lo que hay que construir, con los nombres exactos:

1. **Ingreso (`/ingresar`).** Sigue enviando `{email, password}` a `POST /api/v1/auth/login`. Mira `mfaRequired` en la respuesta:
   - `false`: usa `token` como hoy, sin ningún cambio.
   - `true`: guarda `challenge` (en memoria o en el `sessionStorage`, **no** en `localStorage`) y muestra un campo para el código. Envía `{challenge, code}` a `POST /api/v1/auth/login/mfa`; con `200` usa el `token` de esa respuesta y olvida el desafío. Si responde `401` `INVALID_MFA_CHALLENGE`, vuelve al formulario de correo y contraseña y avisa con el `detail`. Si responde `401` `INVALID_MFA_CODE`, muestra el `detail` y deja reintentar (el desafío sigue sirviendo hasta los 5 minutos). Si responde `429`, muestra el `detail` y respeta `Retry-After`.
   - El mismo campo acepta el código de 6 dígitos **o** un código de recuperación: no hay que distinguirlos en la pantalla, el backend prueba los dos.
2. **Activación del segundo factor** (pantalla de seguridad de la cuenta, alcanzable con sesión iniciada, cualquier rol):
   - `POST /api/v1/auth/mfa/enroll` sin cuerpo. Dibuja el QR desde `otpauthUrl` (o muestra `secret` para escribirlo a mano).
   - Muestra `recoveryCodes` **una sola vez**, con botón de copiar o descargar, y avisa de que no se pueden volver a ver.
   - Pide el código de 6 dígitos de la aplicación y envía `{code}` a `POST /api/v1/auth/mfa/activate`. Con `{active: true}`, la activación terminó; con `400`, el mensaje del `detail` y el usuario sigue en la pantalla (nada se activó).
3. **Desactivación** (misma pantalla): pide un código y envía `DELETE /api/v1/auth/mfa` con `{code}`. `204` significa hecho; `400` código inválido; `409` no había factor. Recuerda que el origen de CORS ya admite `DELETE`.
4. **Reinicio por un administrador.** En la lista de personal del `AUXILIAR`, un botón «Reiniciar segundo factor» que llama `POST /api/v1/staff/{id}/mfa/reset`; en el panel de plataforma, `POST /api/v1/platform/clinics/{clinicId}/staff/{userId}/mfa/reset`. Ambas responden `204` sin cuerpo. No piden código: son el camino de vuelta para quien perdió el teléfono y los códigos.
5. **Si `APP_MFA_ENFORCED=true` y una cuenta sin factor recibe `mfaRequired: true`**, el desafío no se puede resolver: la pantalla debe explicarlo («pídele a un auxiliar que reinicie tu segundo factor») en vez de dejar al usuario reintentando un código que no tiene. Con el interruptor apagado —el valor por defecto— ese caso no existe.

### Verificación del celular por WhatsApp

El paciente no tiene cuenta: antes de agendar desde el sitio público debe demostrar que el celular es suyo. **El backend nunca envía el código**: el paciente lo escribe desde su propio WhatsApp al número de la clínica y el backend lo recibe por el webhook de Meta. Así no hace falta una plantilla de autenticación.

1. `POST /api/v1/public/phone-verifications` con `{"phone":"<celular>"}` valida el número con las mismas reglas del registro de pacientes y responde `201` con `{"verificationId":"…","code":"482913","whatsappUrl":"<enlace de WhatsApp>","expiresAt":"…"}`. El backend genera el código de 6 dígitos y un `verificationId` opaco (32 bytes base64url), guarda **solo los hashes SHA-256** de ambos con vencimiento de 10 minutos y no envía nada. Un código nuevo para el mismo celular invalida el anterior. Sin un número configurado para la clínica responde `503` y no guarda nada.
2. El paciente envía `Mensaje de verificación con el código recibido` al número de la clínica. Meta lo entrega al webhook `POST /api/v1/public/whatsapp/webhook`; el backend convierte el `wa_id` al celular nacional (solo código de país `57`), busca la verificación pendiente de ese mismo número y, si el hash del código coincide, la marca como verificada (actualización condicional, atómica). Un código equivocado suma un intento; al tercero la verificación queda invalidada. Un código correcto enviado desde **otro** celular no verifica nada. Tras verificar, el backend intenta una respuesta de cortesía gratuita; si falla, la verificación no se ve afectada.
3. `POST /api/v1/public/phone-verifications/{verificationId}/token` responde `200` con `{"verificationToken":"<opaco>"}` cuando el mensaje ya verificó el celular. El token son 32 bytes aleatorios en base64url; en la base solo se guarda su hash SHA-256, vale 15 minutos, sirve una sola vez y queda atado al celular. Si aún no llegó el mensaje responde `409`, y el segundo canje del mismo `verificationId` responde `400`.
4. `POST /api/v1/public/appointments` recibe el `verificationToken` como campo obligatorio y lo consume en la **misma transacción** de la cita mediante una actualización condicional (`where usado_en is null`), de modo que dos reservas simultáneas con el mismo token crean una sola cita. La agenda manual del personal (`POST /api/v1/appointments`, rol `AUXILIAR`) no pide token.

Límites y errores:

| Situación | Respuesta |
| --- | --- |
| Más de 3 códigos por celular en una hora, o más de 10 por IP en una hora | `429` `TOO_MANY_CODE_REQUESTS` «Has solicitado demasiados códigos. Intenta de nuevo más tarde.» |
| Mensaje con código incorrecto (o sin código) | La verificación sigue pendiente; el canje responde `409` `VERIFICATION_PENDING` «Aún no recibimos tu mensaje de WhatsApp.» (el código equivocado suma un intento) |
| Tercer intento incorrecto | La verificación queda invalidada; el canje responde `400` `TOO_MANY_ATTEMPTS` «Superaste los intentos permitidos. Solicita un código nuevo.» |
| Verificación vencida, ya canjeada o inexistente | `400` `CODE_EXPIRED` «El código venció. Solicita uno nuevo.» |
| Número de la clínica sin configurar | `503` `VERIFICATION_UNAVAILABLE` «La verificación por WhatsApp no está disponible en este momento.»; no se guarda nada |
| Token ausente, vencido, usado o de otro celular | `400` `PHONE_NOT_VERIFIED` «Verifica tu número de celular para confirmar la cita.»; no se crea la cita |

La IP del cliente sale de `HttpServletRequest#getRemoteAddr()` por defecto. Cuando el backend corre detrás de un proxy (por ejemplo Vercel + Caddy en AWS EC2) esa dirección es la del proxy, así que se configura `APP_VERIFICATION_CLIENT_IP_HEADER=X-Forwarded-For`: el backend toma el primer valor de la lista separada por comas y, si la cabecera falta o viene vacía, vuelve a `getRemoteAddr()`. Como un cliente directo puede falsificar esa cabecera, el límite por IP es solo una defensa complementaria: **el límite duro es el de 3 códigos por celular**.

### Freno a la automatización en los públicos

Los dos puntos de entrada que un bot puede llamar sin cuenta tienen cupo por IP y por hora, en ventanas deslizantes: **10 reservas por hora** en `POST /api/v1/public/appointments` y **120 consultas por hora** en `GET /api/v1/public/availability`. Cada uno lleva su propio contador, así que agotar las reservas no bloquea la disponibilidad que un paciente real necesita, y ninguna otra ruta pública se ve afectada. La IP es la misma que usa la verificación del celular (`APP_VERIFICATION_CLIENT_IP_HEADER`).

La agenda del personal no usa esa ruta: la cita manual y la reprogramación consultan `GET /api/v1/appointments/availability`, que exige sesión y no gasta el cupo por IP. Una clínica comparte una sola dirección entre su personal y sus pacientes, así que contar ahí las lecturas del personal dejaba sin horarios el panel de la auxiliar.

Al superar el cupo la respuesta es `429` con el mismo cuerpo `ProblemDetail` de la API (`code` y `title` `RATE_LIMITED`, mensaje «Demasiadas solicitudes. Espera un momento e intenta de nuevo.») y la cabecera `Retry-After` con los segundos que faltan para que la ventana suelte un hueco.

Una tercera familia, `POST /api/v1/auth/login/mfa`, se cuenta **por minuto** y tiene su propio contador (ver «Segundo factor del personal»).

El conteo vive **en memoria de cada instancia** y no en la base: la disponibilidad se consulta muy seguido y contarla en PostgreSQL costaría una escritura por cada visita al sitio público. Como el despliegue de la API es una sola instancia, el estado se comparte; con varias instancias cada una aplicaría su propio cupo (el límite efectivo se multiplica por el número de instancias) y un reinicio reinicia todas las ventanas. La tabla de contadores tiene un tope fijo de claves (las IP viejas se olvidan o se sueltan al llenarse), de modo que no crece con el número de direcciones vistas. Los tres valores salen de `APP_RATE_LIMIT_ENABLED`, `APP_RATE_LIMIT_APPOINTMENTS_PER_HOUR` y `APP_RATE_LIMIT_AVAILABILITY_PER_HOUR`. El perfil `e2e` sube ambos cupos a `1000` porque la suite agenda y consulta disponibilidad muchas veces desde una sola IP, igual que ya hace con `app.verification.max-codes-*`; el perfil `e2e` nunca se activa en producción.

Los dos límites salen de configuración: `app.verification.max-codes-per-phone-per-hour` (por defecto `3`) y `app.verification.max-codes-per-ip-per-hour` (por defecto `10`). El perfil `e2e` los sube a `1000` porque la suite agenda muchas veces desde una sola IP; en producción se dejan los valores por defecto.

**WhatsApp webhook events.** The signed webhook handles inbound verification text,
`account_update` events, and delivery receipts for confirmations and reminders.
A successful send stores the WhatsApp message ID. The first `delivered` or `read`
receipt records Meta's timestamp and leaves the message `ENVIADO`. A `failed`
receipt for an `ENVIADO` message changes it to `FALLIDO` and shows Meta's error in
the existing reminder status, without a retry. A later delivery receipt cannot
reverse a failure. `sent` receipts and unknown or other-clinic message IDs have
no effect. Processing failures for delivery receipts are logged and acknowledged;
the existing verification error handling is unchanged. A receipt can only be
matched once its send ID has been committed. Sends made before this change or
accepted without a usable ID cannot be matched.

**Configuración en Meta:** la app debe estar en modo *Live* y tener una URL de política de privacidad. El webhook se configura en Meta con la URL pública `https://<backend>/api/v1/public/whatsapp/webhook` y el valor de `APP_WHATSAPP_WEBHOOK_VERIFY_TOKEN`; se suscribe el campo `messages` y la app se suscribe a la WABA. Las peticiones llegan firmadas con `X-Hub-Signature-256` usando el app secret (`APP_WHATSAPP_APP_SECRET`); sin firma válida el backend responde `401` y no procesa nada. **Orden de despliegue:** configura el webhook y las tres variables antes de desplegar este cambio, porque el agendamiento público deja de funcionar si el paciente no puede verificar su celular.

Bajo el perfil `e2e` no se llama a Meta: `POST /api/v1/e2e/whatsapp/inbound` con `{"phone":"<celular>","text":"Mensaje de verificación con el código recibido"}` alimenta el mismo manejador de entrada sin verificar la firma, para las pruebas de extremo a extremo.

### Reportes administrativos

`GET /api/v1/reports?from=2026-10-01&to=2026-10-31&dentistId=3` devuelve el consolidado del periodo para el rol `AUXILIAR`. `dentistId` es opcional: sin él se incluyen todos los odontólogos. El reporte trae:

- `total`: todas las citas del periodo.
- `attended`: citas en estado `ATENDIDA`.
- `cancelled`: citas en estado `CANCELADA`.
- `noShow`: citas en estado `NO_ASISTIO`.
- `noShowRate`: porcentaje entero de inasistencias sobre las citas finalizadas (`ATENDIDA` + `NO_ASISTIO`); es `0` cuando no hay citas finalizadas.
- `daily`: una fila por cada día del rango, con el total y el conteo por estado. Los días sin citas aparecen en cero.

Si `from` es posterior a `to`, la API responde `400` con código `INVALID_DATE_RANGE` y el mensaje «La fecha final debe ser igual o posterior a la inicial.». La misma consulta se descarga como CSV con `GET /api/v1/reports/export`; el archivo se llama `reporte-<desde>-<hasta>.csv`.


For the same date range and optional dentist filter, add `format=pdf` to download an A4 PDF named `reporte-<from>-<to>.pdf`. Omitting `format` or specifying `format=csv` preserves the CSV response; other values return `400`.

El encabezado del PDF lleva el nombre y el logo de la clínica dueña del reporte. Un logo guardado como ruta del sitio (`/brand/logo.png`) se resuelve contra el host de **esa** clínica —su dominio verificado o `{slug}.{app.platform.domain}`—, la misma regla del enlace de gestión, así que el reporte de una clínica nunca dibuja el logo de otra. El logo neutro empaquetado aparece solo cuando la clínica no tiene logo o el valor guardado no es una URL absoluta ni una ruta del sitio.

- `GET /api/v1/reports/history` lists up to 50 PDFs, newest first, with `id`, `from`, `to`, `dentistId`, `dentistName`, `generatedAt`, and `generatedBy`. An unfiltered export has a null dentist ID and name.
- `GET /api/v1/reports/history/{id}/pdf` streams the stored PDF as an attachment. An unknown ID returns `404`. Both endpoints require `AUXILIAR`.

PDFs are uploaded as authenticated raw assets in `villadent/reports` using the Cloudinary credentials above. The API never returns a Cloudinary URL. If Cloudinary is unavailable or not configured, the PDF still downloads but no history entry is written.

### Dentist profiles

- `GET /api/v1/dentists/me/profile` reads the signed-in dentist's profile.
- `PUT /api/v1/dentists/me/profile` updates their names, academic titles, and description.
- `PUT /api/v1/dentists/me/photo` accepts multipart field `photo`: JPEG, PNG, or WebP up to 5 MiB.
- `GET /api/v1/public/dentists` includes the display name, photo URL, titles, and description without staff account data.

The three `/me` operations require `ODONTOLOGO`. The API starts without Cloudinary credentials; photo uploads return 502 until configured. Configure all three Cloudinary variables in the backend environment. Uploads are signed and stored in `villadent/dentists`.
