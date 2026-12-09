# De Villadent a AgendaPro: cómo pasamos de una clínica a un producto multi-clínica

> Documento de explicación del cambio de alcance. No es una guía de instalación ni un contrato de API; es el relato técnico y de negocio de qué había, qué se decidió, qué cambió en la base de datos y qué implica para quien ya conocía Villadent.
>
> Fecha de lectura del repositorio: 2026-12-03. Rama base: `main` en `b0c44af`.

## 1. Resumen

Villadent era un sistema de agenda para **una sola clínica odontológica**: una base de datos, un conjunto de usuarios, un número de WhatsApp y una marca. AgendaPro es el mismo producto convertido en un **SaaS multi-clínica**: un solo despliegue atiende a varias clínicas, cada una con sus datos aislados, su horario, su zona horaria, su marca, su dominio y sus credenciales de WhatsApp y correo. Villadent dejó de ser “el sistema” y pasó a ser la **clínica 1**, el primer inquilino; su operación sigue funcionando, pero ahora comparte aplicación con otras clínicas. El cambio se hizo sin reescribir el producto: se añadió `id_clinica` a las tablas, se aisló cada fila con RLS de PostgreSQL, se resolvió la clínica por host o cabecera, y se construyeron la administración de plataforma, el onboarding y la conexión de WhatsApp por clínica (fuentes: `Desarrollo/docs/saas-multi-tenant-spec.md`; `Desarrollo/backend/src/main/resources/db/migration/V10__clinics.sql` a `V32__reminder_delivery_status.sql`; `Desarrollo/backend/README.md`).

## 2. Punto de partida: Villadent de una sola clínica

Antes de V10 el modelo era el de una clínica única. Las migraciones V1–V9 construyeron el núcleo funcional y ya contenían las reglas que después hubo que “tenantizar”.

| Migración | Qué construyó | Consecuencia para el producto |
| --- | --- | --- |
| `V1__initial_schema.sql` | Roles `AUXILIAR` y `ODONTOLOGO`; usuarios; odontólogos; horarios por odontólogo; procedimientos con duración limitada a 30/45/60/90; pacientes con teléfono único; citas con código único, estados y token de gestión; recordatorios; restricción `citas_sin_cruce` para impedir solapamientos. | El producto ya tenía agenda, disponibilidad, reserva pública y recordatorios, pero con un único conjunto global de datos. |
| `V2__appointment_booking.sql` | Secuencia `citas_codigo_seq` desde 1001; el token de gestión pasa a ser opcional. | Los códigos de cita eran globales y predecibles por secuencia. |
| `V3__reminder_scheduling.sql` | Estado `CANCELADO`; un solo recordatorio `PROGRAMADO` por cita; índice de pendientes. | El recordatorio se modeló como un evento por cita. |
| `V4__report_index.sql` | Índice por fecha de cita. | Optimización de consultas de agenda. |
| `V5__dentist_profile.sql` | Nombre dividido en nombres y apellidos; foto; títulos; descripción. | RF11: perfil público del odontólogo. |
| `V6__generated_reports.sql` | Tabla `reportes_generados` e índice de reportes recientes. | RF10: historial de reportes PDF. |
| `V7__clinic_working_hours.sql` | Horario de clínica metido dentro de `horarios_odontologo`: sábado cerrado, domingo 08:00–13:00, lunes a viernes 08:00–12:00 y 14:00–18:00. | El horario de la clínica quedó mezclado con la disponibilidad de cada odontólogo. |
| `V8__procedure_dentists.sql` | Tabla puente `procedimiento_odontologos`. | RF12: qué odontólogo está capacitado para qué procedimiento. |
| `V9__phone_verifications.sql` | Códigos y tokens de verificación de teléfono. | RF02: verificación del paciente; el diseño original era de código saliente. |

Fuente: las nueve migraciones en `Desarrollo/backend/src/main/resources/db/migration/` y el inventario de acoplamientos de `Desarrollo/docs/saas-multi-tenant-spec.md` (§2).

El acoplamiento a una sola clínica era explícito: no existía columna de clínica; había unicidades globales (`usuarios.correo`, `procedimientos.nombre`, `pacientes.telefono`, `citas.codigo`); el horario de atención estaba dentro de la agenda de cada odontólogo; la zona horaria era fija (`America/Bogota`); y había **un** token de WhatsApp, **una** plantilla, **un** dominio de gestión y **un** origen CORS (fuente: `Desarrollo/docs/saas-multi-tenant-spec.md` §2).

## 3. Por qué un producto multi-clínica

El cambio no fue un refactor técnico aislado: fue un **cambio de alcance del producto**. La tabla de control de cambios lo registra el **28/11/2026** como “cambio de alcance RF14, operación multi-clínica SaaS”, con los casos `CP-RF14-01..16` (fuente: `Documentacion/pruebas/Actividad módulo 2_Tabla Control de cambios y versiones.docx`, versión 1.25).

La decisión de fondo: en lugar de mantener una instalación por clínica, el mismo producto se ofrece a varias clínicas desde un solo despliegue. Villadent pasa a ser el primer inquilino y referencia real. Cada clínica conserva sus datos, su configuración, su marca, su horario y su WhatsApp; la plataforma conserva la operación técnica y la creación de clínicas (fuente: `Desarrollo/docs/saas-multi-tenant-spec.md` §1; `Desarrollo/docs/informe-saas-multiclinica.md`).

Lo que quedó **fuera de alcance** en ese momento: facturación, planes y pagos (solo se reservó la columna `clinicas.plan`), CMS, auto-registro de clínicas por el cliente y cuentas de paciente (fuente: `Desarrollo/docs/saas-multi-tenant-spec.md` §1).

## 4. Decisiones de arquitectura

Cada decisión se presenta como problema → decisión → por qué → consecuencia. Las fuentes principales son `Desarrollo/docs/saas-multi-tenant-spec.md` (decisiones AD1–AD6), las migraciones y el código de `shared/tenancy`.

### 4.1. Una base compartida con `id_clinica` por fila, no una base por clínica

- **Problema:** varias clínicas necesitan aislamiento, pero la plataforma necesita verlas juntas para administrarlas.
- **Decisión:** una sola base PostgreSQL, un solo historial Flyway y una columna `id_clinica` en cada tabla de negocio (AD1).
- **Por qué:** una base por clínica multiplica despliegues, respaldos y migraciones; un esquema por clínica complica la administración central. Con `id_clinica` hay una sola migración y una sola consulta de plataforma.
- **Consecuencia:** todas las tablas de negocio llevan `id_clinica`; las claves únicas globales se reemplazaron por claves compuestas con la clínica; las referencias entre tablas usan claves foráneas compuestas `(id_clinica, id_x)` para que una fila no pueda apuntar a otra clínica (fuente: `V11__tenant_columns.sql`; `Desarrollo/docs/saas-multi-tenant-spec.md` AD1).

### 4.2. RLS forzado + `@TenantId` de Hibernate + `TenantContext`

- **Problema:** una consulta olvidada o un `JOIN` mal escrito podía mezclar datos de dos clínicas.
- **Decisión:** dos capas de aislamiento. En la aplicación, Hibernate 7 con `@TenantId` y un `TenantContext`; en la base, RLS (`ENABLE` y `FORCE`) con la política `id_clinica = current_setting('app.clinic_id')` (AD2).
- **Por qué:** la aplicación evita el error cotidiano; RLS también bloquea consultas nativas, reportes y errores humanos. Es defensa en profundidad, no una sola barrera.
- **Consecuencia:** la aplicación se conecta con `agendapro_app`, un rol **sin** `BYPASSRLS`; la administración de plataforma usa `agendapro_platform`, con `BYPASSRLS`; Flyway corre como dueño del esquema. Cada transacción fija `app.clinic_id`; si no se fija, la política no devuelve filas. El arranque verifica que los roles tengan las propiedades esperadas y se niega a iniciar si no (fuentes: `V12__row_level_security.sql`; `Desarrollo/backend/README.md` §“Roles de base de datos y RLS”; `shared/tenancy/TenantContext.java`; `shared/tenancy/TenantAwareJpaTransactionManager.java`; `shared/tenancy/ClinicScopedDataSource.java`; `shared/tenancy/TenantIdentifierResolver.java`).

Detalle importante: `clinicas` y `dominios_clinica` son la excepción. Tienen RLS forzado, pero además una política de lectura permisiva (`FOR SELECT USING (true)`) para que la resolución pública pueda encontrar la clínica antes de tener un tenant; las escrituras sí quedan sujetas a la política de clínica (fuente: `V12__row_level_security.sql`, líneas 110–120).

`TenantContext` es un `ThreadLocal`, no un `ScopedValue`: guarda la clínica actual, la anterior y el modo de login; usa `NO_CLINIC_ID` para representar “sin clínica” de forma que ninguna fila real coincida. `requireClinicId()` falla si no hay clínica, y `callWith`/`runWith` restauran el valor anterior (fuente: `shared/tenancy/TenantContext.java`).

### 4.3. Resolución de clínica por host, subdominio y cabeceras

- **Problema:** la misma aplicación debe atender `villadent.agendapro.co`, un dominio propio de la clínica y el panel de plataforma.
- **Decisión:** resolver la clínica en `TenantResolutionFilter` con este orden: `X-Clinic-Slug`; `X-Clinic-Host` (dominio propio exacto y verificado); y, si no hay cabecera, el `Host` de la petición. Los hosts de plataforma y administración no tienen clínica. Los hosts reservados se excluyen (AD3).
- **Por qué:** el subdominio es el caso por defecto y el dominio propio es el caso “marca blanca”; una cabecera explícita permite que el frontend corrija el host cuando hay proxies. Nunca se acepta un `id_clinica` por parámetro de ruta.
- **Consecuencia:** una clínica desconocida o inactiva responde `404 clinic_not_found`, no un fallback silencioso. Un dominio propio solo se sirve si existe una fila **verificada** en `dominios_clinica`, la clínica está activa y el host no está reservado ni pertenece a otra clínica. El frontend envía `X-Clinic-Slug` solo para subdominios de plataforma y `X-Clinic-Host` para dominios propios (fuentes: `shared/tenancy/TenantResolutionFilter.java`; `V12__row_level_security.sql`; `V17__clinic_domain_release.sql`; `Desarrollo/frontend/src/app/core/clinic/clinic-slug.interceptor.ts`; `Desarrollo/backend/README.md`).

Los hosts de despliegue están documentados en `Desarrollo/docs/despliegue-dns.md`: `agendapro.co` (plataforma), `admin.agendapro.co` (panel), `{slug}.agendapro.co` (clínica), el dominio propio de cada clínica y el host reservado del proxy.

### 4.4. El JWT lleva `clinicId` y se rechaza en el host de otra clínica

- **Problema:** un usuario autenticado en la clínica A podía intentar usar su token contra el host de la clínica B.
- **Decisión:** el JWT incluye `clinicId`; el filtro compara la clínica del token con la resuelta por host/cabecera y responde `403` si no coinciden. Si la clínica del token está inactiva, responde `401 clinic_inactive` (AD3).
- **Por qué:** el token deja de ser “un usuario” y pasa a ser “un usuario de una clínica”.
- **Consecuencia:** el login resuelve primero la clínica y luego busca `(id_clinica, correo)`. Una cuenta de plataforma no puede iniciar sesión en el host de una clínica, y una cuenta de clínica no puede iniciar sesión en el host de plataforma (fuentes: `shared/tenancy/TenantResolutionFilter.java`; `Desarrollo/backend/README.md` §Login).

### 4.5. El rol `PLATAFORMA` vive fuera de toda clínica

- **Problema:** administrar clínicas no es una tarea de una clínica; no debía quedar dentro de un tenant.
- **Decisión:** insertar el rol `PLATAFORMA` y permitir `usuarios.id_clinica = NULL` solo para ese rol (AD4). La administración usa endpoints `/api/v1/platform/**` y la conexión `agendapro_platform`.
- **Por qué:** separa el poder de plataforma del poder de clínica y evita que un administrador de una clínica vea o cambie otra.
- **Consecuencia:** la base exige `id_clinica IS NOT NULL OR id_rol = 3`; el correo de plataforma es único global, mientras que el correo de una clínica es único dentro de la clínica. Un usuario pertenece a **una** clínica; la tabla de membresías múltiples quedó pospuesta (fuentes: `V11__tenant_columns.sql`; `Desarrollo/docs/saas-multi-tenant-spec.md` AD4; `Desarrollo/backend/README.md`).

### 4.6. El paciente nunca inicia sesión

- **Problema:** el paciente necesitaba consultar, confirmar, cancelar o reprogramar su cita sin crear una cuenta.
- **Decisión (cambio de control 1.3, 22/10/2026):** el paciente no tiene cuenta ni rol. Se identifica por su teléfono, único **por clínica**, y gestiona su cita con un enlace personal e imposible de adivinar que va en el mensaje de WhatsApp.
- **Por qué:** reduce la fricción del agendamiento público y evita construir autenticación de pacientes; el enlace prueba posesión del teléfono/cita.
- **Consecuencia:** los únicos roles que inician sesión son `AUXILIAR`, `ODONTOLOGO` y `PLATAFORMA`. La tabla `pacientes` no es un usuario; su unicidad es `(id_clinica, telefono)`. El token de gestión se guarda hasheado y el enlace se construye con el host de la clínica (fuentes: `Documentacion/pruebas/Actividad módulo 2_Tabla Control de cambios y versiones.docx` versión 1.3; `V1__initial_schema.sql`; `V11__tenant_columns.sql`; `Desarrollo/backend/README.md`; `Desarrollo/docs/despliegue-dns.md`).

### 4.7. Credenciales de WhatsApp por clínica, cifradas

- **Problema:** un solo token y un solo número globales no sirven para varias clínicas; además, un token en variable de entorno es difícil de rotar por clínica.
- **Decisión:** cada clínica tiene una fila en `credenciales_whatsapp` con su `phone_number_id`, su token cifrado, sus plantillas y su idioma (AD6). El cifrado es AES-GCM con una clave de entorno `APP_CREDENTIALS_KEY`; el proveedor de credenciales se consulta en cada envío.
- **Por qué:** cada clínica debe enviar desde su propio número y con sus propias plantillas; el token nunca se guarda en claro ni se serializa en las respuestas.
- **Consecuencia:** cambiar el token o la plantilla de una clínica no exige reiniciar la aplicación. Sin `APP_CREDENTIALS_KEY`, la API arranca pero no puede leer ni guardar credenciales. El camino manual sigue existiendo para clínicas que aún no usan Embedded Signup (fuentes: `V10__clinics.sql`; `V29__whatsapp_embedded_signup.sql`; `modules/clinics/infrastructure/security/AesGcmCredentialCipher.java`; `Desarrollo/backend/README.md` §WhatsApp).

`AesGcmCredentialCipher` usa AES/GCM/NoPadding, IV de 12 bytes, etiqueta de 128 bits y una clave derivada con SHA-256 de `APP_CREDENTIALS_KEY` (fuente: `modules/clinics/infrastructure/security/AesGcmCredentialCipher.java`).

### 4.8. Credenciales de correo por clínica, con buzón de plataforma como respaldo

- **Problema:** verificar correos, enviar enlaces de recuperación y avisar al personal requiere correo; una clínica nueva puede no tener buzón configurado.
- **Decisión:** `credenciales_correo` guarda host, puerto, usuario, secreto cifrado, remitente y nombre por clínica (V21). La regla `EffectiveMailbox` usa el buzón de la clínica si está activo; si no, el buzón de plataforma; si ninguno existe, no hay envío.
- **Por qué:** el correo es parte de la identidad del personal y debe salir con la marca de la clínica cuando sea posible; el buzón de plataforma evita bloquear el alta del primer auxiliar.
- **Consecuencia:** se guarda una **contraseña de aplicación**, nunca la contraseña de la cuenta. Cada envío construye su propio `MailSender`; `MailSenderAutoConfiguration` está excluido para no usar una configuración global accidental. Los recordatorios de citas siguen siendo por WhatsApp (fuentes: `V21__clinic_email.sql`; `Desarrollo/backend/README.md` §Correo).

### 4.9. Verificación de teléfono por mensaje entrante de WhatsApp (decisión que reemplazó el diseño saliente)

- **Problema:** el diseño original enviaba un código por WhatsApp (OTP saliente), pero Meta rechazó las plantillas de autenticación para el número del proyecto.
- **Decisión:** el paciente muestra un código en la web y lo envía **él** por WhatsApp al número de la clínica; el webhook firmado valida el mensaje y consume el código. Es el cambio de control **1.55 (01/12/2026)** y la migración V25.
- **Por qué:** mantiene la prueba de posesión del teléfono sin depender de una plantilla de autenticación que Meta no aprueba.
- **Consecuencia:** `codigos_verificacion` añade `hash_verificacion` y `estado` (`PENDING`/`CONSUMED`) y deja de usar la columna `usado`; el webhook es el punto que confirma. Esto **contradice** la decisión D0 del documento `saas-multi-tenant-spec.md` y la fila 1.30 del control de cambios, que decían “mantener el diseño saliente”. El código y la migración posteriores ganan: la verificación vigente es entrante (fuentes: `V25__verification_inbound.sql`; `Documentacion/pruebas/Actividad módulo 2_Tabla Control de cambios y versiones.docx` versión 1.55; `Desarrollo/docs/saas-multi-tenant-spec.md` D0).

### 4.10. MFA TOTP para el personal

- **Problema:** las cuentas de personal administran agendas y datos de pacientes; una contraseña sola no basta.
- **Decisión:** TOTP con secreto cifrado, `totp_ultimo_paso` para evitar reutilización y códigos de recuperación de un solo uso (V23).
- **Por qué:** segundo factor estándar, sin depender de SMS; los códigos de recuperación evitan quedar bloqueado si se pierde el dispositivo.
- **Consecuencia:** el secreto TOTP se cifra con la misma clave AES-GCM; los códigos de recuperación se guardan hasheados; el rol `PLATAFORMA` puede tener fila de recuperación con `id_clinica` nulo (fuente: `V23__staff_mfa.sql`).

### 4.11. Revocación de sesiones al cambiar la contraseña

- **Problema:** al cambiar una contraseña, las sesiones abiertas en otros dispositivos seguían siendo válidas.
- **Decisión:** `usuarios.version_sesion` (V30) y el claim `sv` en el JWT. Al cambiar la contraseña se incrementa la versión y los tokens con una versión anterior se rechazan.
- **Por qué:** el cambio de contraseña debe cerrar todas las sesiones, no solo la actual.
- **Consecuencia:** el token deja de ser válido aunque no haya expirado; el cambio se registra en el control de cambios 1.76 (fuentes: `V30__staff_session_version.sql`; `Documentacion/pruebas/Actividad módulo 2_Tabla Control de cambios y versiones.docx` versión 1.76).

### 4.12. Embedded Signup como Tech Provider de Meta, con el camino manual como respaldo

- **Problema:** conectar el WhatsApp de cada clínica a mano no escala y obliga a la plataforma a manipular tokens de terceros.
- **Decisión:** la plataforma se registra una vez como Tech Provider de Meta y cada clínica conecta su propia WABA mediante Embedded Signup (B13). El camino manual se conserva como fallback. La implementación está en la migración V29 y el cambio de control 1.75 (02/12/2026).
- **Por qué:** cada clínica es dueña de su cuenta de WhatsApp y paga a Meta directamente; la plataforma no revende mensajes ni asume el costo por volumen.
- **Consecuencia:** `credenciales_whatsapp` gana `waba_id`, `origen` (`manual`/`embedded`), `estado_conexion` (`conectado`, `conectado_sin_plantillas`, `requiere_reconexion`, `desconectado`, `restringido`), fechas y `pin_cifrado`; se añade `intenciones_embedded_signup` con `state` hasheado y expiración de 10 minutos. El webhook `account_update` marca la conexión como desconectada o restringida. El token de configuración de 60 días no se renueva proactivamente: un error de autenticación pasa a `requiere_reconexion`. Los pasos administrativos de Meta (verificación de negocio, App Review, configuración de la app) siguen pendientes y se documentan en `meta-tech-provider-guia.md` (fuentes: `V29__whatsapp_embedded_signup.sql`; `Desarrollo/docs/b13-embedded-signup-spec.md`; `Desarrollo/docs/meta-tech-provider-guia.md`; control de cambios 1.75).

### 4.13. Módulos hexagonales y reglas de arquitectura con ArchUnit

- **Problema:** al crecer el producto, las dependencias entre capas se degradan.
- **Decisión:** módulos por capacidad (`appointments`, `assistants`, `clinics`, `dentists`, `patients`, `procedures`, `reminders`, `reports`, `staff`, `users`, `verification`, `webhooks`) con capas `application`, `domain`, `infrastructure`; lo transversal en `shared` (tenancy, seguridad, correo, WhatsApp, rate limit, reloj, Cloudinary).
- **Por qué:** el cambio multi-clínica tocó muchas áreas; una arquitectura explícita evita que el aislamiento quede solo en la cabeza de una persona.
- **Consecuencia:** `ArchitectureRulesTest` y `ArchitectureTest` verifican las reglas; `shared` no puede depender de módulos de negocio (fuentes: `Desarrollo/backend/src/main/java/co/edu/unipamplona/villadent/modules`; `shared`; `src/test/java/co/edu/unipamplona/villadent/ArchitectureRulesTest.java`).

### 4.14. Pruebas en paralelo al desarrollo, con trazabilidad al plan

- **Problema:** el curso exige que un requisito esté terminado solo cuando sus casos de prueba pasan; el cambio multi-clínica añadió requisitos y casos nuevos.
- **Decisión:** cada caso del plan ISO/IEC/IEEE 29119-3 se implementa en el nivel que indica la columna `Nivel` y se nombra con su ID (`CP-RFxx-nn`) para poder rastrearlo con una búsqueda.
- **Por qué:** la trazabilidad no se reconstruye al final; se escribe con la prueba.
- **Consecuencia:** hay pruebas de unidad, integración con Testcontainers y E2E con Playwright; la cobertura de rama mínima del 70 % aplica a las reglas de disponibilidad y recordatorios. Los casos `CP-RF14-01..37` cubren el producto multi-clínica (fuentes: `CLAUDE.md` §Test plan; `Documentacion/pruebas/Actividad módulo 2_Plan de pruebas.docx`; `Desarrollo/e2e/README.md`).

## 5. Cambios en la base de datos

### 5.1. Migraciones V10–V32

| Migración | Qué añade o cambia | Por qué / consecuencia |
| --- | --- | --- |
| `V10__clinics.sql` | Crea `clinicas`, `dominios_clinica`, `horarios_clinica`, `configuracion_clinica` y `credenciales_whatsapp`; siembra Villadent como clínica 1, sus horarios, su configuración y su contador de citas. | Primer paso del multi-tenant: la clínica existe como entidad y Villadent conserva su operación. |
| `V11__tenant_columns.sql` | Añade `id_clinica` a usuarios, odontólogos, horarios, procedimientos, puente procedimiento-odontólogo, pacientes, citas, recordatorios, reportes, códigos y tokens; inserta el rol `PLATAFORMA`; reemplaza unicidades globales por compuestas; añade FKs compuestas e índices prefijados. Rellena con la clínica 1. | Evita referencias cruzadas entre clínicas y permite que dos clínicas tengan el mismo correo, teléfono, nombre de procedimiento o código de cita. |
| `V12__row_level_security.sql` | Activa y fuerza RLS en las tablas de clínica; crea políticas por `app.clinic_id`; excepción de lectura para `clinicas` y `dominios_clinica`; roles `agendapro_app` y `agendapro_platform`; revoca escrituras de la app sobre `flyway_schema_history` y `roles`. | Convierte el aislamiento en una garantía de la base, no solo de la aplicación. |
| `V13__clinic_appointment_counter.sql` | Ajusta `clinicas.siguiente_cita` al máximo entre el valor actual y el último código de la secuencia. | Evita que una clínica reutilice códigos ya emitidos. |
| `V14__clinic_audit_columns.sql` | Añade `clinicas.creado_por`; `credenciales_whatsapp.creado_por` y `creado_en`. | Auditoría de quién creó la clínica y sus credenciales. |
| `V15__clinic_domain_lower_unique.sql` | Índice único sobre `lower(dominio)`. | Los dominios no distinguen mayúsculas. |
| `V16__clinic_whatsapp.sql` | Añade `clinicas.whatsapp` y lo rellena con el teléfono. | Separa el teléfono de contacto del número de WhatsApp público. |
| `V17__clinic_domain_release.sql` | `dominios_clinica` pasa a historial: `id_dominio`, `registrado_en`, `liberado_en`, `liberado_por`; la unicidad aplica solo a dominios vigentes. | Un dominio liberado puede reclamarse de nuevo tras una verificación nueva; se conserva el historial. |
| `V18__cleanup_legacy_clinic_hours.sql` | Elimina la secuencia `citas_codigo_seq`; documenta que `horarios_odontologo` ya no representa el horario de la clínica. No borra ni mueve horarios. | Limpieza del modelo viejo; el horario de clínica vive en `horarios_clinica` y la disponibilidad del odontólogo se valida contra él. |
| `V19__clinic_accent_color.sql` | Añade `configuracion_clinica.color_acento` con validación hexadecimal. | Segundo color de marca, con contraste AA en el frontend. |
| `V20__clinic_favicon.sql` | Añade `configuracion_clinica.favicon_url`. | Favicon por clínica. |
| `V21__clinic_email.sql` | Crea `credenciales_correo` con RLS. | Correo por clínica para verificación, recuperación y avisos de identidad. |
| `V22__email_verification.sql` | Añade `usuarios.correo_verificado_en` (con valor por defecto para no bloquear cuentas existentes) y `tokens_verificacion_correo`. | Verificación de correo de personal; token de un solo uso con 24 h. |
| `V23__staff_mfa.sql` | Añade secreto TOTP cifrado, fecha de activación y último paso; crea `codigos_recuperacion_mfa`. | Segundo factor y recuperación. |
| `V24__reminder_kind.sql` | Añade `recordatorios.tipo` (`CONFIRMACION`/`RECORDATORIO`); la unicidad de pendientes pasa a `(id_cita, tipo)`; añade plantilla de confirmación. | Permite confirmación al reservar y recordatorio posterior sin que se pisen. |
| `V25__verification_inbound.sql` | Añade `hash_verificacion` y `estado` a `codigos_verificacion`; rellena y elimina `usado`. | Cambia la verificación de teléfono a mensaje entrante. |
| `V26__assistant_profile.sql` | Crea `auxiliares` y rellena desde los nombres de `usuarios`. | Perfil público del auxiliar, equivalente al del odontólogo. |
| `V27__staff_password_reset.sql` | Añade `usuarios.debe_cambiar_password` y `tokens_restablecimiento_password`. | Recuperación y cambio de contraseña; token de un solo uso con 1 h; la contraseña temporal obliga a cambiarla. |
| `V28__procedure_duration_range.sql` | Sustituye la lista fija de duraciones por un rango de 5 a 480 minutos. | RF12: duración libre y realista por procedimiento. |
| `V29__whatsapp_embedded_signup.sql` | Amplía `credenciales_whatsapp` con WABA, origen, estado de conexión, fechas, motivo, PIN cifrado y auditoría; crea `intenciones_embedded_signup`. | Conexión de WhatsApp por clínica con Embedded Signup y reconexión. |
| `V30__staff_session_version.sql` | Añade `usuarios.version_sesion`. | Revocar todas las sesiones al cambiar la contraseña. |
| `V31__assistant_position.sql` | Añade `auxiliares.cargo` con valor por defecto “Auxiliar administrativa”. | El perfil público del auxiliar muestra su cargo. |
| `V32__reminder_delivery_status.sql` | Añade `recordatorios.id_mensaje_whatsapp` (único por clínica cuando existe) y `recordatorios.fecha_entrega`. | El sistema guarda el identificador que devuelve WhatsApp y registra la entrega o el fallo que Meta informa después por el webhook (`CP-RF05-10`). |

Fuente: cada archivo en `Desarrollo/backend/src/main/resources/db/migration/`.

### 5.2. Modelo de seguridad de la base

- RLS **forzado** en todas las tablas con `id_clinica`; la política usa `current_setting('app.clinic_id', true)` y falla cerrada si el valor está vacío.
- `clinicas` y `dominios_clinica` permiten lectura pública (necesaria para resolver la clínica antes de tener tenant) y escritura sujeta a la clínica.
- `agendapro_app` no tiene `BYPASSRLS`: es el rol de la aplicación.
- `agendapro_platform` tiene `BYPASSRLS`: se usa solo para administración de plataforma, login de plataforma, conteo de códigos por IP y búsqueda de citas por enlace de gestión.
- El dueño del esquema (por ejemplo `villadent` en desarrollo) se usa solo para Flyway.
- El arranque comprueba estos roles (`app.datasource.require-rls-roles`) y se niega a iniciar si no se cumplen.

Fuentes: `V12__row_level_security.sql`; `Desarrollo/backend/README.md` §“Roles de base de datos y RLS”; `shared/tenancy/TenantAwareJpaTransactionManager.java`; `shared/tenancy/ClinicScopedDataSource.java`.

## 6. Modelo de datos actual

El siguiente diagrama resume las tablas principales **después de V32**. Se deriva de las migraciones, no de memoria. Las tablas de verificación y de intenciones también llevan `id_clinica`; se muestran sus relaciones para que el aislamiento sea visible.

```mermaid
erDiagram
    CLINICAS ||--o{ DOMINIOS_CLINICA : "tiene"
    CLINICAS ||--|| CONFIGURACION_CLINICA : "configura"
    CLINICAS ||--o{ HORARIOS_CLINICA : "define"
    CLINICAS ||--o| CREDENCIALES_WHATSAPP : "conecta"
    CLINICAS ||--o| CREDENCIALES_CORREO : "envía"
    CLINICAS ||--o{ USUARIOS : "agrupa"
    ROLES ||--o{ USUARIOS : "asigna"
    USUARIOS ||--o| ODONTOLOGOS : "perfil"
    USUARIOS ||--o| AUXILIARES : "perfil"
    ODONTOLOGOS ||--o{ HORARIOS_ODONTOLOGO : "disponibilidad"
    ODONTOLOGOS ||--o{ PROCEDIMIENTO_ODONTOLOGOS : "realiza"
    PROCEDIMIENTOS ||--o{ PROCEDIMIENTO_ODONTOLOGOS : "asignado"
    PACIENTES ||--o{ CITAS : "agenda"
    ODONTOLOGOS ||--o{ CITAS : "atiende"
    PROCEDIMIENTOS ||--o{ CITAS : "tipo"
    CITAS ||--o{ RECORDATORIOS : "genera"
    USUARIOS ||--o{ REPORTES_GENERADOS : "solicita"
    ODONTOLOGOS ||--o{ REPORTES_GENERADOS : "filtra"
    USUARIOS ||--o{ TOKENS_VERIFICACION_CORREO : "verifica"
    USUARIOS ||--o{ TOKENS_RESTABLECIMIENTO_PASSWORD : "restablece"
    USUARIOS ||--o{ CODIGOS_RECUPERACION_MFA : "recupera"
    CLINICAS ||--o{ INTENCIONES_EMBEDDED_SIGNUP : "inicia"
    CLINICAS ||--o{ CODIGOS_VERIFICACION : "verifica"
    CLINICAS ||--o{ TOKENS_VERIFICACION : "verifica"

    CLINICAS {
        bigint id_clinica PK
        varchar slug UK
        varchar nombre
        varchar nombre_corto
        varchar direccion
        varchar telefono
        varchar whatsapp
        varchar zona_horaria
        varchar codigo_pais
        varchar prefijo_cita
        int siguiente_cita
        varchar plan
        boolean activa
        bigint creado_por FK
    }
    DOMINIOS_CLINICA {
        bigint id_dominio PK
        varchar dominio
        bigint id_clinica FK
        boolean verificado
        timestamptz registrado_en
        timestamptz liberado_en
        bigint liberado_por FK
    }
    CONFIGURACION_CLINICA {
        bigint id_clinica PK
        varchar logo_url
        varchar logo_oscuro_url
        varchar favicon_url
        varchar color_primario
        varchar color_acento
        varchar descripcion_sitio
        text politica_privacidad
        time recordatorio_dia_antes
        time recordatorio_mismo_dia
    }
    HORARIOS_CLINICA {
        bigint id_horario PK
        bigint id_clinica FK
        smallint dia_semana
        varchar nombre_turno
        time hora_inicio
        time hora_fin
        boolean activo
    }
    CREDENCIALES_WHATSAPP {
        bigint id_clinica PK
        varchar phone_number_id UK
        varchar waba_id
        varchar numero_negocio
        bytea token_cifrado
        varchar plantilla_recordatorio
        varchar plantilla_confirmacion
        varchar plantilla_verificacion
        varchar origen
        varchar estado_conexion
        bytea pin_cifrado
        boolean activo
    }
    CREDENCIALES_CORREO {
        bigint id_clinica PK
        varchar host
        int puerto
        varchar usuario
        bytea secreto_cifrado
        varchar remitente
        varchar remitente_nombre
        boolean activo
    }
    ROLES {
        bigint id_rol PK
        varchar nombre UK
    }
    USUARIOS {
        bigint id_usuario PK
        bigint id_clinica FK
        varchar nombre
        varchar correo
        varchar password_hash
        bigint id_rol FK
        boolean activo
        timestamptz correo_verificado_en
        bytea totp_secret_cifrado
        boolean debe_cambiar_password
        int version_sesion
    }
    ODONTOLOGOS {
        bigint id_odontologo PK
        bigint id_clinica FK
        bigint id_usuario FK
        varchar primer_nombre
        varchar primer_apellido
        varchar especialidad
        text_array titulos_academicos
        varchar foto_url
        varchar descripcion
        boolean activo
    }
    AUXILIARES {
        bigint id_auxiliar PK
        bigint id_clinica FK
        bigint id_usuario FK
        varchar primer_nombre
        varchar primer_apellido
        varchar cargo
        varchar foto_url
        varchar descripcion
        boolean activo
    }
    HORARIOS_ODONTOLOGO {
        bigint id_horario PK
        bigint id_clinica FK
        bigint id_odontologo FK
        smallint dia_semana
        time hora_inicio
        time hora_fin
        boolean activo
    }
    PROCEDIMIENTOS {
        bigint id_procedimiento PK
        bigint id_clinica FK
        varchar nombre
        int duracion_min
        boolean activo
    }
    PROCEDIMIENTO_ODONTOLOGOS {
        bigint id_clinica FK
        bigint id_procedimiento FK
        bigint id_odontologo FK
        timestamptz creado_en
    }
    PACIENTES {
        bigint id_paciente PK
        bigint id_clinica FK
        varchar nombre_completo
        varchar telefono
        boolean activo
    }
    CITAS {
        bigint id_cita PK
        bigint id_clinica FK
        varchar codigo
        bigint id_paciente FK
        bigint id_odontologo FK
        bigint id_procedimiento FK
        date fecha
        time hora
        int duracion_min
        varchar estado
        varchar origen
        varchar token_gestion_hash UK
        int version
    }
    RECORDATORIOS {
        bigint id_recordatorio PK
        bigint id_clinica FK
        bigint id_cita FK
        varchar tipo
        varchar canal
        timestamptz programado_para
        timestamptz fecha_envio
        varchar estado_envio
        int intentos
        varchar id_mensaje_whatsapp
        timestamptz fecha_entrega
    }
    REPORTES_GENERADOS {
        bigint id PK
        bigint id_clinica FK
        date desde
        date hasta
        bigint id_odontologo FK
        bigint id_usuario FK
        timestamptz generado_en
        varchar cloudinary_public_id
    }
    CODIGOS_VERIFICACION {
        bigint id_codigo PK
        bigint id_clinica FK
        varchar telefono
        varchar hash_codigo
        varchar hash_verificacion UK
        varchar estado
        timestamptz expira_en
        int intentos
        varchar ip_cliente
    }
    TOKENS_VERIFICACION {
        bigint id_token PK
        bigint id_clinica FK
        varchar hash_token UK
        varchar telefono
        timestamptz expira_en
        timestamptz usado_en
    }
    TOKENS_VERIFICACION_CORREO {
        bigint id_token PK
        bigint id_clinica FK
        bigint id_usuario FK
        varchar hash_token UK
        timestamptz expira_en
        timestamptz usado_en
    }
    TOKENS_RESTABLECIMIENTO_PASSWORD {
        bigint id_token PK
        bigint id_clinica FK
        bigint id_usuario FK
        varchar hash_token UK
        timestamptz expira_en
        timestamptz usado_en
    }
    CODIGOS_RECUPERACION_MFA {
        bigint id_codigo PK
        bigint id_usuario FK
        bigint id_clinica FK
        varchar hash_codigo
        timestamptz usado_en
    }
    INTENCIONES_EMBEDDED_SIGNUP {
        uuid id PK
        bytea state_hash
        bigint id_clinica FK
        bigint id_usuario FK
        timestamptz creado_en
        timestamptz expira_en
        timestamptz usado_en
    }
```

### 6.1. Descripción breve de las tablas

| Tabla | Rol |
| --- | --- |
| `clinicas` | Inquilino raíz: slug, nombre, contacto, zona horaria, país, prefijo y contador de códigos, plan, estado activo. |
| `dominios_clinica` | Historial de dominios propios; solo los vigentes (`liberado_en IS NULL`) pueden ser únicos y verificarse. |
| `configuracion_clinica` | Marca y operación: logos, favicon, colores, descripción pública, política de privacidad y horas de recordatorio. |
| `horarios_clinica` | Turnos de atención por día (1 = lunes … 7 = domingo); un día sin turnos está cerrado. |
| `credenciales_whatsapp` | Credenciales y plantillas de WhatsApp por clínica, cifradas; estado de conexión del Embedded Signup. |
| `credenciales_correo` | Buzón saliente por clínica para verificación y recuperación. |
| `roles` | `AUXILIAR`, `ODONTOLOGO`, `PLATAFORMA`. |
| `usuarios` | Cuentas de personal; `id_clinica` nulo solo para `PLATAFORMA`. |
| `odontologos` | Perfil profesional y público del odontólogo. |
| `auxiliares` | Perfil público del auxiliar, con cargo. |
| `horarios_odontologo` | Disponibilidad declarada por odontólogo; se cruza con `horarios_clinica`. |
| `procedimientos` | Catálogo por clínica, con duración entre 5 y 480 minutos. |
| `procedimiento_odontologos` | Qué odontólogo puede realizar qué procedimiento. |
| `pacientes` | Paciente por clínica, identificado por teléfono único dentro de la clínica. |
| `citas` | Cita con código por clínica, estado, origen y token de gestión; la restricción `citas_sin_cruce` impide solapamientos por odontólogo. |
| `recordatorios` | Mensajes de confirmación o recordatorio por cita, con estado de envío e intentos, identificador del mensaje en WhatsApp y hora de entrega. |
| `reportes_generados` | Historial de reportes PDF guardados en Cloudinary. |
| `codigos_verificacion` | Códigos de verificación de teléfono; el modo vigente es entrante por WhatsApp. |
| `tokens_verificacion` | Tokens de un solo uso asociados a la verificación de teléfono. |
| `tokens_verificacion_correo` | Tokens de un solo uso para verificar el correo del personal (24 h). |
| `tokens_restablecimiento_password` | Tokens de un solo uso para restablecer contraseña (1 h). |
| `codigos_recuperacion_mfa` | Códigos de recuperación de MFA, hasheados y de un solo uso. |
| `intenciones_embedded_signup` | Intenciones de Embedded Signup con `state` hasheado, expiración de 10 minutos y uso único. |

## 7. Qué se implementó nuevo

La tabla agrupa por capacidad y enlaza con el requisito y los casos del plan cuando existen. No todas las capacidades tienen un caso propio; se indica “—”.

| Capacidad | Qué se implementó | Requisito | Casos |
| --- | --- | --- | --- |
| Panel de plataforma y onboarding | Listado, creación, activación/desactivación de clínicas, dominio propio, personal y credenciales desde `/plataforma`. La clínica se crea desde `POST /api/v1/platform/clinics`. | RF14 | `CP-RF14-12`, `CP-RF14-13`, `CP-RF14-17`, `CP-RF14-35` |
| Perfil público de la clínica (contrato §6.0) | `GET /api/v1/public/clinic` y `GET/PUT /api/v1/clinic/settings`; la clínica se resuelve por host o cabecera, nunca por parámetro. | RF14 | `CP-RF14-01`, `CP-RF14-02`, `CP-RF14-21`; `PublicClinicContractTest` |
| Marca por clínica | Logo, logo oscuro, favicon, color primario y color de acento; el tema oscuro ignora la marca cuando corresponde. | RF14 / RNF02 | `CP-RF14-14`, `CP-RF14-18`, `CP-RNF02-03`, `CP-RF14-37` |
| Dominio propio | `X-Clinic-Host` con coincidencia exacta y dominio verificado; sin fallback; historial y liberación de dominios. | RF14 | `CP-RF14-20`, `CP-RF14-21`, `CP-RF14-37` |
| WhatsApp por clínica | Credenciales cifradas, plantillas de recordatorio, confirmación y verificación, idioma y estado de conexión. | RF05 / RF14 | `CP-RF14-10`, `CP-RF14-11`, `CP-RF14-34` |
| Embedded Signup (B13) | Intenciones con `state`, finalización, estados de conexión, PIN cifrado, webhook `account_update`, reconexión. | RF14 | `CP-RF14-22` a `CP-RF14-36` |
| Confirmación y recordatorio | Mensaje de confirmación al reservar o reprogramar y recordatorio programado; dos tipos por cita. | RF05 / RF06 | `CP-RF05-05` a `CP-RF05-10`; `CP-RF06-07` |
| Verificación de teléfono entrante | El paciente envía el código por WhatsApp; el webhook firmado lo valida; límites por teléfono e IP. | RF02 | `CP-RF02-04` a `CP-RF02-13` |
| Cuentas de personal | Verificación de correo, MFA TOTP, recuperación de contraseña, contraseña temporal y cierre de sesiones. | RF09 / RF15 | `CP-RF15-01` a `CP-RF15-12`; `CP-RF14-13` |
| Perfil del auxiliar | Nombres, foto, descripción y cargo; tarjeta pública en el equipo. | RF11 | `CP-RF11-13` a `CP-RF11-19` |
| Procedimientos con rango de duración | Duración libre entre 5 y 480 minutos y relación con odontólogos capacitados. | RF12 | `CP-RF12-01` a `CP-RF12-08` |
| Reportes | PDF con logo y datos de la clínica; historial privado en Cloudinary; CSV conservado. | RF10 | Casos de RF10 en el plan |
| Horario y zona horaria por clínica | Turnos por día, día cerrado, zona horaria y horas de recordatorio por clínica. | RF07 / RF14 | `CP-RF14-08`, `CP-RF14-09`; `CP-RF07-04`, `CP-RF07-05` |
| Aislamiento verificable | RLS forzado, roles separados, pruebas de catálogo y de filas cero sin clínica. | RF14 | `CP-RF14-15`, `CP-RF14-16` |
| Sesión revocable | `version_sesion` y claim `sv`; el cambio de contraseña cierra las demás sesiones. | RF15 | Control de cambios 1.76 |

Fuentes: `Desarrollo/docs/saas-multi-tenant-spec.md`; `Desarrollo/docs/saas-contrato-6.0.md`; `Documentacion/pruebas/Actividad módulo 2_Plan de pruebas.docx`; migraciones V10–V32; pruebas en `Desarrollo/backend/src/test` y `Desarrollo/frontend/src`.

## 8. Cambios importantes de comportamiento para quien conocía Villadent

- **La URL ya no es una sola.** Villadent se sirve en `villadent.agendapro.co` (o en su dominio propio verificado). El host de plataforma no muestra la clínica; el host de una clínica no permite entrar con una cuenta de plataforma (fuente: `Desarrollo/backend/README.md` §Login; `despliegue-dns.md`).
- **El correo es único por clínica, no global.** Dos clínicas pueden tener `ana@clinica.co`; dentro de una clínica sigue siendo único (fuente: `V11__tenant_columns.sql`).
- **El teléfono del paciente es único por clínica.** El mismo paciente puede existir en dos clínicas con historias separadas; no se comparte información entre ellas (fuente: `V11__tenant_columns.sql`; `CP-RF14-06`).
- **Los códigos de cita llevan prefijo y contador por clínica.** Ya no hay una secuencia global; cada clínica emite `{prefijo}-####` desde su propio contador (fuentes: `V10__clinics.sql`; `V13__clinic_appointment_counter.sql`; `V18__cleanup_legacy_clinic_hours.sql`).
- **El horario de la clínica manda.** La disponibilidad pública es la intersección entre la agenda del odontólogo y los turnos de `horarios_clinica`; un día sin turnos está cerrado. Las filas viejas de `horarios_odontologo` ya no generan horario de clínica (fuentes: `V7__clinic_working_hours.sql`; `V18__cleanup_legacy_clinic_hours.sql`; control de cambios 1.40).
- **Cada clínica tiene su WhatsApp y su correo.** Cambiar la plantilla o el token de una clínica no afecta a las demás ni exige reiniciar (fuente: `Desarrollo/backend/README.md`).
- **La verificación del paciente cambió de dirección.** Antes el sistema enviaba un código; ahora el paciente lo envía por WhatsApp. Quien tenga documentación vieja debe leer la sección 4.9 (fuente: `V25__verification_inbound.sql`; control de cambios 1.55).
- **Hay confirmación además de recordatorio.** Una cita puede tener un mensaje de confirmación y un recordatorio; la unicidad de pendientes es por `(id_cita, tipo)` (fuente: `V24__reminder_kind.sql`).
- **El personal tiene más identidad.** Correo verificado, MFA, recuperación de contraseña, contraseña temporal forzada y cierre de sesiones (fuentes: `V22`, `V23`, `V27`, `V30`).
- **El auxiliar tiene perfil público.** Ya no es solo una cuenta: tiene nombres, foto, descripción y cargo (fuentes: `V26__assistant_profile.sql`; `V31__assistant_position.sql`).
- **Los procedimientos ya no tienen cuatro duraciones fijas.** Aceptan cualquier entero entre 5 y 480 minutos (fuente: `V28__procedure_duration_range.sql`).
- **Una clínica inactiva bloquea sesiones, login y recordatorios.** No basta con ocultarla en el panel (fuente: control de cambios 1.26; `CP-RF14-17`).

## 9. Modelo de negocio propuesto

### 9.1. Conclusión

Esta sección es una **propuesta de negocio**, no una decisión ya registrada en el repositorio. El modelo que mejor encaja con lo construido es **SaaS vertical B2B**: una suscripción mensual por clínica, con tramos según el número de profesionales activos. No es un marketplace ni una licencia única. La arquitectura ya es multi-tenant, el valor es recurrente (agenda + reducción de ausencias con recordatorios) y el onboarding puede ser autoservicio desde el panel de plataforma y Embedded Signup.

### 9.2. Por qué SaaS vertical

- **Valor recurrente:** la clínica no compra un programa, compra que su agenda funcione y que los pacientes lleguen. El recordatorio y la confirmación son valor que se repite cada mes.
- **Costo marginal bajo:** un solo despliegue atiende a muchas clínicas; añadir una clínica no exige otro servidor ni otra base (fuente: `saas-multi-tenant-spec.md` AD1).
- **Onboarding repetible:** crear la clínica desde el panel, configurar marca, horario y WhatsApp; el Embedded Signup reduce el trabajo manual de conexión (fuente: `b13-embedded-signup-spec.md`).
- **Datos separados por clínica:** el aislamiento por RLS es también una promesa comercial: cada clínica no ve a las demás.

### 9.3. Lo que no encaja

- **Licencia única o instalación en premises:** cada clínica necesitaría su servidor, sus actualizaciones y su respaldo; se pierde la ventaja del despliegue único.
- **Comisión por cita:** la mayoría de las citas vienen de pacientes que ya son de la clínica. Cobrar por cita se percibe como cobrar por los propios pacientes y empuja a inflar la agenda.
- **Freemium puro:** cada mensaje de plantilla de WhatsApp tiene un costo real que Meta cobra a la clínica. Un plan gratuito para siempre no escala si la plataforma asume ese costo.

### 9.4. Cómo se cobra

- **Suscripción mensual por clínica**, con tramos por número de profesionales activos. Nombres ilustrativos: «Consultorio» (1 profesional), «Clínica» (2–5), «Clínica plus» (6 o más). Los nombres y los límites exactos son una propuesta, no una decisión del repositorio: **Supuesto por validar**.
- **Servicio de onboarding opcional y cobrado una vez:** dominio propio, configuración de plantillas en WhatsApp Manager, carga inicial de datos.
- **Pago anual con descuento** y **prueba gratuita** acotada. Duraciones y porcentajes: **Supuesto por validar**.
- **Precio basado en valor:** anclarlo en el costo de una cita perdida y en lo que la clínica paga hoy por herramientas de agenda. No hay cifras en el repositorio; cualquier número debe validarse con clínicas reales.

### 9.5. Costos de WhatsApp y quién paga

Con Embedded Signup, cada clínica es dueña de su WABA y paga a Meta con su propio método de pago. La plataforma **no revende mensajes** ni asume el costo por volumen; por eso el precio de la suscripción no depende del número de mensajes. Es una consecuencia de diseño, no una tarifa inventada. La guía de Meta y el precio vigente deben consultarse en la documentación oficial de Meta antes de fijar cualquier precio; las fechas y tarifas concretas no se copian aquí (fuentes: `b13-embedded-signup-spec.md`; `meta-tech-provider-guia.md`).

### 9.6. Papel de Villadent

Villadent es el **primer cliente, piloto y caso de referencia**. Su operación permite medir el valor real: tasa de ausencias antes y después de los recordatorios, tiempo de agenda, uso de confirmaciones. Esa medición es una propuesta; no hay todavía un informe de resultados en el repositorio (**Supuesto por validar**).

### 9.7. Legal y confianza (Colombia)

- La clínica es la **responsable** del dato del paciente; la plataforma es **encargada** del tratamiento. Hace falta un acuerdo de tratamiento de datos y una política de privacidad por clínica.
- Los datos de una cita pueden revelar información de salud; deben tratarse con cuidado y no mezclarse entre clínicas.
- La Ley 1581 de 2012 es el marco citado; los detalles concretos deben validarse con asesoría legal (**Supuesto por validar**).

### 9.8. Métricas para saber si el modelo funciona

Clínicas activas, MRR, churn, citas por clínica, tasa de ausencias y tasa de entrega de recordatorios. La última es medible desde que el sistema registra el estado de entrega que informa WhatsApp (`CP-RF05-10`, `V32__reminder_delivery_status.sql`, ver sección 12); falta probarlo contra la API real de Meta.

## 10. Operación y despliegue

### 10.1. Hosts

| Host | Función |
| --- | --- |
| `agendapro.co` | Sitio de producto y host de plataforma; solo cuentas `PLATAFORMA`. |
| `admin.agendapro.co` | Panel de administración de plataforma. |
| `{slug}.agendapro.co` | Sitio público y acceso del personal de una clínica. |
| Dominio propio de la clínica | Solo si está verificado en `dominios_clinica` y la clínica está activa. |
| `api.agendapro.co` | API en la VM AWS EC2 t4g.small, detrás de Caddy. |
| Host reservado del proxy | No se interpreta como clínica; se configura en `APP_PLATFORM_RESERVED_HOSTS` (tras la migración, `api.agendapro.co`; antes, el host de Tailscale). |

Fuente: `Desarrollo/docs/despliegue-dns.md`; `Desarrollo/backend/README.md`.

### 10.2. Frontend y DNS

El frontend se despliega en Vercel. `vercel.json` reescribe `/api/:path*` hacia el host del API y el resto hacia `index.html`; las cabeceras de seguridad (CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP) son las mismas en todos los hosts. El CSP incluye `connect.facebook.net` y los marcos de Facebook para Embedded Signup, y Cloudinary para imágenes. Los dominios y certificados los gestiona Vercel; el subdominio comodín `*.agendapro.co` apunta a Vercel (fuente: `Desarrollo/frontend/vercel.json`; `despliegue-dns.md`).

El destino de producción de la API es una VM **AWS EC2 t4g.small** (ARM64, Ubuntu 24.04) en el **Free plan**, que ejecuta la API y PostgreSQL 16 en Docker Compose con Caddy para TLS; el `rewrite` apunta a `https://api.agendapro.co/api/:path*`. El paso a paso y el anexo con la alternativa de Azure están en `despliegue-produccion.md`.

### 10.3. Variables de entorno (sin secretos)

| Variable | Para qué |
| --- | --- |
| `APP_CREDENTIALS_KEY` | Clave AES-GCM para secretos de WhatsApp y correo. |
| `APP_PLATFORM_DOMAIN` | Dominio de plataforma; también base de los subdominios de clínica y CORS. |
| `APP_PLATFORM_ADMIN_DOMAIN` | Host del panel de administración. |
| `APP_PLATFORM_RESERVED_HOSTS` | Hosts que nunca se interpretan como clínica. |
| `APP_DEFAULT_CLINIC_SLUG` | Clínica por defecto en desarrollo; debe quedar vacía antes de la segunda clínica en producción. |
| `APP_MANAGE_LINK_BASE` | Solo desarrollo/E2E; en producción se ignora y el enlace usa el host de la clínica. |
| `APP_EMAIL_PLATFORM_*` | Buzón de plataforma: host, puerto, usuario, contraseña de aplicación, remitente y nombre. |
| `APP_WHATSAPP_API_URL`, `APP_WHATSAPP_APP_SECRET`, `APP_WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Nivel plataforma de WhatsApp y validación del webhook. |
| `META_APP_ID`, `META_CONFIG_ID`, `META_GRAPH_VERSION` | Configuración pública del Embedded Signup. |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Conexión de la aplicación (`agendapro_app`). |
| `DB_OWNER_USER`, `DB_OWNER_PASSWORD` | Flyway y dueño del esquema. |
| `PLATFORM_DB_USER`, `PLATFORM_DB_PASSWORD` | Conexión de plataforma (`agendapro_platform`). |
| `JWT_SECRET` | Firma del JWT; mínimo 32 bytes. |
| `BOOTSTRAP_ADMIN_*`, `BOOTSTRAP_PLATFORM_*` | Creación inicial del primer auxiliar y del administrador de plataforma; se dejan vacías después. |

Fuente: `Desarrollo/backend/README.md` §Variables de entorno. Los secretos reales no se documentan aquí.

### 10.4. Perfiles y arranque

- `SPRING_PROFILES_ACTIVE=production` (o `prod`) es obligatorio en producción; solo cambia la decisión del enlace de gestión: `APP_MANAGE_LINK_BASE` se ignora y cada recordatorio usa el host de su clínica.
- `demo` siembra datos de demostración y **nunca** debe ejecutarse en producción.
- `e2e` usa un WhatsApp falso; **nunca** debe ejecutarse en producción.
- El arranque verifica los roles de base de datos y falla si `agendapro_app` es superusuario o tiene `BYPASSRLS`, o si `agendapro_platform` no tiene `BYPASSRLS` ni es superusuario.

Fuente: `Desarrollo/backend/README.md`; `Desarrollo/backend/src/main/resources/application.properties`.

### 10.5. Qué hace el administrador de plataforma

Crear clínicas, activarlas o desactivarlas, asignar dominio propio, configurar WhatsApp (manual o Embedded Signup), configurar correo, consultar el personal y restablecer MFA. No entra a la agenda de una clínica como si fuera su auxiliar: su rol es de plataforma (fuentes: `Desarrollo/docs/saas-multi-tenant-spec.md` §5; `Desarrollo/backend/README.md`; el panel en `Desarrollo/frontend/src/app/features/platform`).

## 11. Riesgos y pendientes

1. **Verificación de negocio y App Review de Meta.** Sin negocio verificado y permisos avanzados, una clínica real no puede completar Embedded Signup. La guía administrativa está pendiente de ejecución y la lista de documentos para Colombia no se pudo verificar (fuente: `meta-tech-provider-guia.md`).
2. **Entidad legal para la app de Meta (D10 abierto).** No está decidido qué negocio verificado será dueño de la app; el proyecto de curso puede no tener entidad legal (fuente: `meta-tech-provider-guia.md`; `b13-embedded-signup-spec.md` D10).
3. **`CP-RF14-33` es una prueba manual** de conexión real con Meta; no se automatiza (fuente: plan de pruebas).
4. **La URL de los botones de las plantillas de recordatorio y confirmación debe coincidir con el dominio de la clínica.** Si se cambia el dominio, ambas plantillas de Meta deben actualizarse; el enlace se construye con el host de la clínica (fuente: `despliegue-dns.md`).
5. **Configuración de plantillas en producción.** Cada WABA debe tener sus plantillas aprobadas; el estado `conectado_sin_plantillas` existe precisamente para eso (fuente: `V29__whatsapp_embedded_signup.sql`; `b13-embedded-signup-spec.md`).
6. **`demo` y `e2e` nunca en producción.** El perfil `e2e` simula WhatsApp y el perfil `demo` siembra datos; ejecutarlos en producción falsearía el comportamiento (fuente: `Desarrollo/backend/README.md`).
7. **Protección de datos.** La clínica es responsable y la plataforma encargada; falta cerrar el acuerdo de tratamiento y la política por clínica. Validar con asesoría legal (fuente: `saas-multi-tenant-spec.md` §9; sección 9.7).
8. **Una sola instancia del API y límites en memoria.** Los límites de verificación y de endpoints públicos viven en memoria; con varias instancias no se comparten. Es una deuda de despliegue (fuente: `saas-multi-tenant-spec.md` §9; `spec-mejoras-2-identidad-y-datos.md`).
9. **`APP_DEFAULT_CLINIC_SLUG` debe quedar vacía antes de la segunda clínica en producción.** Si no, un host desconocido podría caer en la clínica por defecto (fuente: `Desarrollo/backend/README.md`; `despliegue-dns.md`).
10. **Dominio propio y `X-Clinic-Host`.** El documento `despliegue-dns.md` describe un estado anterior (el interceptor enviaba `X-Clinic-Slug` y un dominio con etiqueta distinta al slug podía fallar). El código actual envía `X-Clinic-Host` para dominios propios y el backend exige coincidencia exacta; aun así debe validarse en producción (fuentes: `despliegue-dns.md`; `clinic-slug.interceptor.ts`; `TenantResolutionFilter.java`).
11. **`X-Forwarded-Host` y proxy.** No se acepta `X-Forwarded-Host` para evitar suplantación, y `server.forward-headers-strategy` no está habilitado; es deuda si el proxy no preserva el host (fuente: `despliegue-dns.md`).
12. **~~Tareas A11, A14 y A15.~~ Ya están hechas.** Una versión anterior de este documento las daba por pendientes, siguiendo `saas-tareas-restantes.md`, que estaba desactualizado. En el código: cada envío lee las credenciales de WhatsApp de su clínica (A11, `GetClinicWhatsAppCredentialsUseCase#forClinic`), `V18__cleanup_legacy_clinic_hours.sql` existe (A14) y en `application.properties` solo quedan los ajustes de plataforma `app.whatsapp.*` (A15).
13. **El contrato §6.0 está pendiente de firma B.** El backend ya garantiza la forma; el documento sigue marcado como borrador (fuente: `saas-contrato-6.0.md`).
14. **El encabezado de `b13-embedded-signup-spec.md` dice “no implementado”, pero el código y el control de cambios 1.75 dicen lo contrario.** El código gana; el documento debe actualizarse (fuente: `b13-embedded-signup-spec.md`; `V29__whatsapp_embedded_signup.sql`; control de cambios 1.75).
15. **Token de Meta de 60 días sin renovación proactiva.** Un error de autenticación lleva a `requiere_reconexion`; la clínica debe reconectar (fuente: `b13-embedded-signup-spec.md` D9; `V29`).
16. **Cabecera de estado `sin_conexion`.** La especificación B13 la menciona, pero el `CHECK` de V29 no la incluye; la ausencia de fila representa “sin conexión”. Es una diferencia de vocabulario, no un estado almacenable (fuentes: `b13-embedded-signup-spec.md`; `V29`).

## 12. Cambios integrados el 2026-12-03

No queda trabajo en curso sobre este tema. Los dos cambios que estaban en ramas ya están en `main`:

- **El mensaje de verificación nombra la clínica.** El texto que el paciente envía por WhatsApp dice «Mi código de verificación de <nombre corto> es <código>», con el nombre corto de la clínica del sitio (o su nombre completo si no tiene nombre corto), en lugar de «Villadent» para todas. Caso `CP-RF02-13`; control de cambios 1.82 (fuente: `modules/verification/application/VerificationMessageBuilder.java`).
- **Registro del estado de entrega que informa WhatsApp.** El recordatorio guarda el identificador del mensaje; `delivered`/`read` registran la hora de entrega, `failed` pasa el envío de `ENVIADO` a `FALLIDO` con el código y el título del error, sin reintento, y ningún aviso retrocede un estado ni toca otra clínica. Caso `CP-RF05-10`; migración `V32`; control de cambios 1.83. Límites conocidos: un aviso que llega antes de guardar el identificador no se asocia, y aún no se probó contra la API real de Meta (fuentes: `V32__reminder_delivery_status.sql`; `modules/reminders/application/RecordReminderDeliveryService.java`; `Desarrollo/backend/README.md`).

## 13. Glosario

| Término | Significado |
| --- | --- |
| **Clínica / tenant / inquilino** | Cada negocio odontológico que usa el producto. Villadent es la clínica 1. |
| **Plataforma** | La operación técnica y comercial que administra las clínicas; rol `PLATAFORMA`, fuera de todo tenant. |
| **RLS** | Row Level Security de PostgreSQL: la base filtra filas por `app.clinic_id` aunque la consulta no lo pida. |
| **`id_clinica`** | Columna que identifica al inquilino en cada tabla de negocio. |
| **WABA** | WhatsApp Business Account: la cuenta de WhatsApp Business de una clínica. |
| **Plantilla** | Mensaje preaprobado por Meta para iniciar una conversación de WhatsApp. |
| **Embedded Signup** | Flujo de Meta por el que una clínica conecta su WABA desde el producto, sin que la plataforma manipule su token a mano. |
| **Tech Provider** | Rol de Meta que permite a la plataforma ofrecer Embedded Signup a otras empresas. |
| **Slug** | Identificador corto y único de la clínica, usado en `{slug}.agendapro.co`. |
| **Dominio propio** | Dominio de la clínica, registrado en `dominios_clinica` y verificado por el operador; no se acepta alias no verificado. |
| **Token de gestión** | Enlace personal que permite al paciente ver, confirmar, cancelar o reprogramar su cita sin cuenta. |
| **`sv` / `version_sesion`** | Versión de sesión en el JWT; al cambiarla se invalidan las sesiones anteriores. |
| **MFA / TOTP** | Segundo factor basado en tiempo, con aplicación autenticadora. |
| **Buzón efectivo** | Regla que elige el correo de la clínica o, si no existe, el de plataforma. |
| **Código de cita** | `{prefijo}-####`, con prefijo y contador por clínica. |
| **Cita sin cruce** | Restricción de exclusión que impide dos citas solapadas del mismo odontólogo. |
| **Perfil público** | Datos de la clínica, odontólogos y auxiliares que se muestran en el sitio de reserva. |

---

### Fuentes principales

- `Desarrollo/docs/saas-multi-tenant-spec.md` — alcance, decisiones AD1–AD6, plan de datos y arquitectura.
- `Desarrollo/docs/saas-contrato-6.0.md` — contrato del perfil público de la clínica.
- `Desarrollo/docs/despliegue-dns.md` — hosts, DNS, resolución y deuda de despliegue.
- `Desarrollo/docs/informe-saas-multiclinica.md` — reporte de la primera etapa multi-clínica.
- `Desarrollo/docs/b13-embedded-signup-spec.md` — Embedded Signup, estados y decisiones D6–D13.
- `Desarrollo/docs/meta-tech-provider-guia.md` — pasos administrativos pendientes en Meta.
- `Desarrollo/docs/saas-tareas-restantes.md` y `spec-mejoras-2-identidad-y-datos.md` — trabajo pendiente y plan de identidad.
- `Desarrollo/backend/README.md` — operación, roles de base de datos, variables y resolución de login.
- `Desarrollo/backend/src/main/resources/db/migration/V1__initial_schema.sql` a `V32__reminder_delivery_status.sql` — modelo real.
- `Documentacion/pruebas/Actividad módulo 2_Tabla Control de cambios y versiones.docx` — historia de decisiones y fechas.
- `Documentacion/pruebas/Actividad módulo 2_Plan de pruebas.docx` — requisitos RF01–RF15 y casos CP-RFxx-nn.
- `CLAUDE.md` — reglas del proyecto y política de pruebas.
