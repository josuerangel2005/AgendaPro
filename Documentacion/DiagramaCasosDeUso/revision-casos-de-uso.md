# Revisión de los casos de uso frente al código

Fecha de revisión: 2026-12-03.
Alcance: diagramas `Documentacion/DiagramaCasosDeUso/CU-01..CU-10 y CU_General` (fecha 2026-11-08) contrastados con el plan de pruebas (`Documentacion/pruebas/Actividad módulo 2_Plan de pruebas.docx`, RF01–RF15 y RNF01–RNF04) y con el código de `Desarrollo/backend` y `Desarrollo/frontend`.

Regla de evidencia: cada afirmación de comportamiento cita una ruta de código o un caso `CP-*` del plan. Las rutas del backend se abrevian como `backend/.../modules/...` y corresponden a `Desarrollo/backend/src/main/java/co/edu/unipamplona/villadent/`; las del frontend a `Desarrollo/frontend/src/app/`. Lo que no se pudo comprobar en el código o en el plan se marca como **supuesto**.

## 1. Revisión de los casos de uso existentes

| CU | Nombre | Actores en el diagrama | ¿Coincide con el código? | Diferencias encontradas | Evidencia |
|---|---|---|---|---|---|
| CU-01 | Consultar disponibilidad de horarios | Paciente, Auxiliar | Sí | El diagrama incluye «Seleccionar profesional / tipo de consulta / fecha»; el código selecciona procedimiento, odontólogo, día y hora. La disponibilidad se calcula por odontólogo y duración del procedimiento (RF03, RF04). | `backend/.../modules/appointments/infrastructure/web/PublicAvailabilityController.java` (`GET /api/v1/public/availability`), `AppointmentController.java` (`GET /api/v1/appointments/availability`); `frontend/features/public/components/booking-flow.ts` (paso «Elige tu horario»); `CP-RF01-01..03`, `CP-RF03-01..02`, `CP-RF04-01..06` |
| CU-02 | Registrar la información del paciente | Paciente, Auxiliar | Sí, con precisión pendiente | El diagrama dice «Ingresar número del paciente»; el dato real es el celular, identificador único del paciente. La verificación del celular es un caso de uso aparte (ver CU-14). | `backend/.../modules/patients/infrastructure/web/PatientController.java` (`POST /api/v1/patients`); `backend/.../modules/appointments/infrastructure/web/PublicAppointmentController.java` (`POST /api/v1/public/appointments`); `frontend/features/public/components/booking-flow.ts` (paso «Tus datos»); `CP-RF02-01..03`, `CP-RF02-09` |
| CU-03 | Agendar cita de forma autónoma | Paciente | Sí | El paciente no se autentica: agenda desde el sitio público y la cita queda ligada a su celular verificado (decisión de control de cambios 1.3). Debe indicarse «Paciente (no autenticado)». | `backend/.../modules/appointments/infrastructure/web/PublicAppointmentController.java`; `frontend/features/public/components/booking-flow.ts` (`STEPS = ['Elige tu horario', 'Tus datos', 'Confirma tu cita']`); `CP-RF07-01..05`, `CP-RF02-04`, `CP-RF02-09` |
| CU-04 | Registrar cita manualmente | Auxiliar | Sí | El alcance real incluye elegir paciente existente o registrarlo, y la cita manual se refleja de inmediato en la web (RF08). | `backend/.../modules/appointments/infrastructure/web/AppointmentController.java` (`POST /api/v1/appointments`); `CP-RF08-01..03` |
| CU-05 | Enviar recordatorio automático | Sistema | Sí, con relación a corregir | El envío automático existe (18:00 del día anterior y 08:00 del mismo día, con reintentos). El diagrama lo modela como «extendido por CU-06»; en el código el recordatorio incluye el enlace de gestión que habilita CU-06. Se sugiere `<<include>>` hacia la generación del enlace, no `<<extend>>`. | `backend/.../modules/reminders/infrastructure/scheduling/ReminderScheduler.java`, `.../application/SendDueRemindersService.java`, `.../application/WhatsAppReminderSender.java`; `CP-RF05-01..09` |
| CU-06 | Confirmar, cancelar o reprogramar cita | Paciente | Sí, con precisión pendiente | Se ejecuta desde el enlace personal e impredecible enviado por WhatsApp, sin inicio de sesión. Actor correcto: «Paciente (no autenticado)». | `backend/.../modules/appointments/infrastructure/web/ManagedAppointmentController.java` (`GET /{token}`, `POST /{token}/confirm`, `/cancel`, `/reschedule`); `frontend/features/public/pages/appointment-page.ts`, `features/public/components/appointment-actions.ts`; `CP-RF06-01..07` |
| CU-07 | Iniciar sesión y controlar acceso por rol | Auxiliar, Odontólogo/Especialista | Parcial | Faltan el rol `PLATAFORMA` y el segundo factor (MFA), que el código ya contempla. El nombre correcto del rol en la interfaz es «Odontólogo», no «Odontólogo/Especialista». El acceso por rol se aplica en backend y en el guard del frontend. | `backend/.../shared/security/SecurityConfig.java` (mapa de rutas y roles), `modules/users/domain/model/Role.java` (`AUXILIAR`, `ODONTOLOGO`, `PLATAFORMA`), `modules/users/domain/model/MfaPolicy.java`; `frontend/core/guards/staff-access.ts`, `features/staff/pages/login-page.ts`; `CP-RF09-01..04` |
| CU-08 | Gestionar agendas independientes por profesional | Auxiliar, Odontólogo/Especialista | Parcial | El auxiliar crea, consulta y activa/desactiva horarios de cada odontólogo; el odontólogo consulta su propia agenda, pero no administra horarios (las escrituras de horarios están restringidas a `AUXILIAR` en `SecurityConfig`). | `backend/.../modules/dentists/infrastructure/web/DentistController.java` (`POST/GET /{dentistId}/schedules`, `PATCH .../activar|desactivar`); `backend/.../shared/security/SecurityConfig.java`; `frontend/features/staff/pages/agenda-page.ts`, `my-agenda-page.ts`; `CP-RF03-01..02` |
| CU-09 | Configurar duración según tipo de procedimiento | Auxiliar | Parcial | La duración del procedimiento se configura en la gestión de procedimientos (RF12, 5–480 min) y alimenta el cálculo de disponibilidad. «Validar tiempo y cruces de horario» pertenece a la reserva (RF03/RF04), no a la configuración del procedimiento. | `backend/.../modules/procedures/infrastructure/web/ProcedureController.java` (`POST /api/v1/procedures`, `PUT /{id}/dentists`); migración `V28__procedure_duration_range.sql`; `frontend/features/staff/pages/admin-procedures-page.ts`; `CP-RF04-01..06`, `CP-RF12-01..08` |
| CU-10 | Generar reportes administrativos | Auxiliar administrativa | Sí | El reporte incluye filtro por odontólogo, periodo, exportación PDF/CSV, historial y guardado en Cloudinary; el actor del sistema es el rol `AUXILIAR` (etiqueta de interfaz «Auxiliar administrativa»). | `backend/.../modules/reports/infrastructure/web/ReportController.java` (`GET /api/v1/reports`, `/export`, `/history`, `/history/{id}/pdf`); `frontend/features/staff/pages/reports-page.ts`; `CP-RF10-01..13` |

## 2. Casos de uso faltantes

El producto evolucionó a SaaS multi-clínica (RF14) y agregó recuperación de contraseña/MFA (RF15), estado de entrega de WhatsApp (RF05-10) y verificación del celular del paciente (RF02). Nada de eso aparece en CU-01..CU-10.

| Nuevo CU | Nombre | Actores | Requisito y casos del plan | Evidencia en el código |
|---|---|---|---|---|
| CU-11 | Administrar la plataforma multi-clínica | Administrador de plataforma; Meta/WhatsApp (actor secundario) | RF14 (SaaS): alta de clínica y primer auxiliar, dominios propios, conexión de WhatsApp por embedded signup, correo y marca de la clínica, aislamiento por clínica. `CP-RF14-01..29` | `backend/.../modules/clinics/infrastructure/web/PlatformClinicController.java` (`GET/POST /api/v1/platform/clinics`, `PATCH /{id}`, `POST /{id}/domains/{domain}/release`, `PUT /{id}/whatsapp`, `PUT /{id}/email`, `POST /{id}/assistant/verification`), `PlatformWhatsAppController.java`, `ClinicSettingsController.java`; migraciones `V12__row_level_security.sql`, `V21__clinic_email.sql`, `V29__whatsapp_embedded_signup.sql`; `frontend/features/platform/pages/platform-clinics-page.ts`; rol `PLATAFORMA` en `SecurityConfig.java` |
| CU-12 | Recuperar contraseña y gestionar MFA | Auxiliar, Odontólogo; Administrador de plataforma (restablecimiento) | RF15: enlace de recuperación, cambio con sesión abierta, contraseña temporal, MFA obligatorio para `AUXILIAR` y `PLATAFORMA`, verificación de correo. `CP-RF15-01..13`, `CP-RF09-01` | `backend/.../modules/users/infrastructure/web/AuthController.java` (`POST /api/v1/auth/password/forgot`, `/password/reset`, `PUT /password`, `/login/mfa`, `/mfa/enroll`, `/mfa/activate`, `DELETE /mfa`, `/verify-email`), `PlatformStaffPasswordController.java`, `PlatformStaffMfaController.java`; `modules/users/domain/model/MfaPolicy.java`; migraciones `V22__email_verification.sql`, `V23__staff_mfa.sql`, `V27__staff_password_reset.sql`; `frontend/features/staff/pages/password-recovery-page.ts`, `forced-password-change-page.ts` |
| CU-13 | Consultar el estado de entrega de los mensajes de WhatsApp | Sistema; Meta/WhatsApp (actor secundario) | RF05-10: el webhook registra `delivered` o `FALLIDO` (error 131026), sin reintento, y los estados tardíos no retroceden; el estado se ve en la agenda. `CP-RF05-04`, `CP-RF05-10` | `backend/.../modules/webhooks/infrastructure/web/WhatsAppWebhookController.java`, `modules/reminders/infrastructure/web/ReminderDeliveryStatusHandler.java`, `modules/reminders/application/RecordReminderDeliveryService.java`; migración `V32__reminder_delivery_status.sql`; `frontend/features/staff/pages/agenda-page.ts` |
| CU-14 | Verificar el celular del paciente por WhatsApp | Paciente (no autenticado); Meta/WhatsApp (actor secundario) | RF02: el paciente envía un mensaje de WhatsApp a la clínica, la web espera y valida, con vencimiento, máximo de intentos y límite de solicitudes. `CP-RF02-04..10`, `CP-RF02-12..13` | `backend/.../modules/verification/infrastructure/web/PhoneVerificationController.java` (`POST /api/v1/public/phone-verifications`, `POST /{id}/token`), `VerificationInboundMessageHandler.java`, `modules/verification/application/RequestVerificationCodeService.java`; migración `V9__phone_verifications.sql`; `frontend/features/public/components/booking-flow.ts` («Verificar por WhatsApp») |
| CU-15 | Gestionar el perfil del personal | Auxiliar, Odontólogo | RF11: perfil propio, foto (JPG/PNG/WebP, máximo 5 MB), ficha pública del odontólogo y separación de nombres. `CP-RF11-01..19` | `backend/.../modules/dentists/infrastructure/web/DentistProfileController.java` (`GET/PUT /api/v1/dentists/me/profile`, `PUT /photo`), `modules/assistants/infrastructure/web/AssistantProfileController.java`, `PublicDentistController.java`; migración `V26__assistant_profile.sql`; `frontend/features/staff/pages/dentist-profile-page.ts`, `assistant-profile-page.ts` |
| CU-16 | Gestionar los procedimientos | Auxiliar | RF12: registrar procedimiento, duración 5–480 min, asignación de odontólogos capacitados, activar/desactivar. `CP-RF12-01..08` | `backend/.../modules/procedures/infrastructure/web/ProcedureController.java` (`POST /api/v1/procedures`, `PUT /{id}/dentists`, `PATCH /{id}/activar|desactivar`); migración `V28__procedure_duration_range.sql`; `frontend/features/staff/pages/admin-procedures-page.ts` |
| CU-17 | Gestionar el personal de la clínica | Auxiliar | RF13: agregar odontólogo/auxiliar, editar, desactivar (con bloqueo si hay citas futuras), reenviar verificación de correo y restablecer MFA. `CP-RF13-01..08` | `backend/.../modules/staff/infrastructure/web/StaffController.java` (`GET/POST /api/v1/staff`, `PUT /{id}`, `PATCH /{id}/activar|desactivar`, `POST /{id}/verify-email`, `POST /{id}/mfa/reset`); `frontend/features/staff/pages/admin-staff-page.ts` |

Nota: CU-16 y CU-17 también cubren parte de lo que CU-09 y CU-04 insinuaban; se separan porque en el código son módulos y permisos distintos (procedimientos y personal). **Supuesto:** el plan llama «RF11 Perfil del personal», «RF12 Gestión de procedimientos» y «RF13 Gestión del personal»; los identificadores se tomaron de la sección 12 del plan.

## 3. Actores que deben agregarse o cambiarse

| Actor | Cambio | Justificación |
|---|---|---|
| Administrador de plataforma | Agregar | Rol `PLATAFORMA` en `modules/users/domain/model/Role.java`; administra clínicas, dominios, WhatsApp, correo y el primer auxiliar (RF14; `CP-RF14-12`, `CP-RF14-20`). Las cuentas de plataforma solo se aprovisionan internamente (`PlatformRoleNotAssignableException`, `PLATFORM_ROLE_NOT_ASSIGNABLE` 403). |
| Meta/WhatsApp | Agregar como actor secundario | Sistema externo que entrega mensajes, recibe el mensaje entrante de verificación y notifica estados de entrega (RF02, RF05-10, RF14-22). |
| Paciente (no autenticado) | Precisar | El paciente nunca inicia sesión (control de cambios 1.3); agenda desde el sitio público y gestiona su cita con un enlace personal. Los CU-01, CU-02, CU-03, CU-06 y CU-14 lo usan así. |
| Odontólogo/Especialista | Renombrar a «Odontólogo» | El rol y la etiqueta de interfaz son `ODONTOLOGO` / «Odontólogo» (`Role.java`, `frontend/features/staff/staff-sections.ts`). No existe el rol «Especialista». |
| Sistema | Mantener, con matiz | Se usa en CU-05 y CU-13 como actor de proceso automático; no es una persona. Es aceptable como actor secundario del sistema, pero conviene etiquetarlo «Sistema (proceso automático)». |
| Auxiliar administrativa | Unificar con «Auxiliar» | El rol técnico es `AUXILIAR`; «Auxiliar administrativa» es la etiqueta de la interfaz (`staff-sections.ts`). Usar un solo nombre en todos los diagramas. |

## 4. Cambios priorizados en los diagramas

1. **Alta prioridad (bloquea la lectura del alcance actual):**
   - Agregar el actor «Administrador de plataforma» y el caso CU-11 (RF14), porque el producto ya es multi-clínica.
   - Agregar el actor «Meta/WhatsApp» como secundario.
   - Cambiar «Paciente» por «Paciente (no autenticado)» en CU-03 y CU-06.
   - Agregar CU-12 (RF15), porque el inicio de sesión actual exige recuperación de contraseña y MFA.
2. **Prioridad media (comportamiento existente sin diagrama):**
   - Agregar CU-14 (verificación del celular, RF02) y CU-13 (estado de entrega, RF05-10).
   - Corregir en CU-08 que el odontólogo consulta su agenda, pero no administra horarios.
3. **Prioridad baja (consistencia y trazabilidad):**
   - Agregar CU-15, CU-16 y CU-17 (RF11, RF12, RF13) o, si se prefiere un diagrama más pequeño, enlazarlos desde CU-04/CU-09.
   - Renombrar «Odontólogo/Especialista» a «Odontólogo» y unificar «Auxiliar administrativa» con «Auxiliar».
   - Revisar la relación CU-05/CU-06: el recordatorio incluye el enlace de gestión, no la extensión dibujada.
   - Actualizar `CU_General` con todos los actores y casos.

## 5. Cambios aplicados a los diagramas en esta revisión

- Se crearon `CU-11.drawio` a `CU-17.drawio` con el mismo estilo nativo de draw.io de `CU-01` (frontera `swimlane`, casos de uso en elipse, actores `umlActor`, asociaciones sin flecha y `<<include>>` discontinuo):
  - CU-11: Administrar la plataforma multi-clínica.
  - CU-12: Recuperar contraseña y gestionar MFA.
  - CU-13: Consultar el estado de entrega de los mensajes de WhatsApp.
  - CU-14: Verificar el celular del paciente.
  - CU-15: Gestionar el perfil del personal.
  - CU-16: Gestionar los procedimientos.
  - CU-17: Gestionar el personal de la clínica.
- Se actualizó `CU_General.drawio`: ahora incluye CU-01 a CU-17 y los actores Sistema, Paciente, Auxiliar, Odontólogo, Administrador de plataforma y Meta/WhatsApp.
- Se regeneraron los PNG de los diagramas nuevos y del general con draw.io 32.7.4 (`drawio --no-sandbox --export --format png`). No se borró ningún PNG existente; los PNG de CU-01 a CU-10 se conservan tal como estaban.
- No se modificó el contenido de CU-01 a CU-10: sus diferencias quedan documentadas arriba para que el equipo decida si las corrige en una próxima iteración.

## 6. Supuestos y límites

- La fecha de los diagramas originales (2026-11-08) y la existencia de CU-01..CU-10 se tomaron de los archivos del repositorio.
- El plan de pruebas es la fuente de requisitos; los nombres y la numeración de RF se citan de su sección 12. Los casos `CP-*` citados son los que cubren cada flujo.
- No se verificó el comportamiento en ejecución (no se levantó la aplicación); la coincidencia se estableció por lectura de controladores, configuración de seguridad, rutas del frontend y migraciones.
- La regeneración de PNG se hizo en este entorno con draw.io 32.7.4. Si el equipo usa otra versión, puede repetir la exportación; los `.drawio` son la fuente de verdad.

## 7. Cambios aplicados el 2026-12-08

Se aplicaron los hallazgos de `odd/briefs/D4-review.md` (verificados contra `RolePermissions.java`, `SecurityConfig.java`, `V34__multi_role_and_admin.sql` y `MfaPolicy.java`). Todos los diagramas se reescribieron como XML sin comprimir con el estilo nativo de `CU-01`/`CU-14`/`CU-17`: frontera `swimlane`, casos de uso en elipse gris `#F1F1F1`, actores `umlActor`, asociaciones sin flecha, `«include»`/`«extend»` discontinuos y generalización con triángulo hueco. Los `CU-03` a `CU-10` eran importaciones de PlantUML: se eliminó el atributo `plantUmlData` y las envolturas `UserObject` para que el XML sea editable directamente, porque mantener el texto PlantUML sincronizado con el dibujo no era viable; el contenido y el estilo visual se conservaron.

Reglas de actores aplicadas: ADMIN hereda todo lo de Auxiliar y añade reportes y desactivar/reactivar personal y restablecer MFA; Auxiliar gestiona agenda, citas, pacientes, procedimientos, configuración de la clínica y alta de personal; Odontólogo solo consulta su agenda y su perfil; el Administrador de plataforma no tiene permisos de clínica; el MFA es obligatorio para Auxiliar, ADMIN y Administrador de plataforma.

- **CU-01**: los «include» ahora nombran odontólogo, procedimiento y día y hora; la relación mal dibujada «Seleccionar tipo de consulta → CU-01» se sustituyó por flechas correctas desde el caso base; actor «Paciente (no autenticado)».
- **CU-02**: «Ingresar número del paciente» pasó a «Ingresar el celular del paciente»; se agregaron «Verificar el celular del paciente (CU-14)» y «Aceptar la autorización de tratamiento de datos (CU-18)»; se añadió el caso «Gestionar pacientes» (Auxiliar/ADMIN) y el actor ADMIN por generalización.
- **CU-03**: actor «Paciente (no autenticado)»; incluye CU-14 y la autorización de datos (CU-18).
- **CU-04**: incluye CU-02 como «paciente existente o nuevo»; actor ADMIN por generalización.
- **CU-05**: se eliminó la extensión errónea CU-06 → CU-05; se agregó «Generar el enlace de gestión de la cita»; actor secundario Meta/WhatsApp; se agregó «Registrar el estado de entrega (CU-13)».
- **CU-06**: actor «Paciente (no autenticado)» con acceso por enlace/token; se eliminó la extensión a CU-05; se agregó «Eliminar mis datos (CU-18)» como extensión.
- **CU-07**: actores «Odontólogo», «Auxiliar», ADMIN y Administrador de plataforma; la plataforma participa en el inicio de sesión y en «Gestionar el MFA propio». El inicio de sesión incluye «Verificar el segundo factor (MFA)»; ADMIN hereda las asociaciones de Auxiliar.
- **CU-08**: «Odontólogo/Especialista» pasó a «Odontólogo»; el Odontólogo solo se asocia a «Consultar su agenda»; «Actualizar la agenda» queda para Auxiliar (y ADMIN por herencia).
- **CU-09**: se eliminó «Validar tiempo y cruces de horario» (pertenece al agendamiento); la duración se muestra como 5–480 min, igual que CU-16.
- **CU-10**: actor único ADMIN; se agregaron «Consultar el historial» y «Exportar el reporte (PDF/CSV)» como extensiones.
- **CU-11**: se eliminó la auto-inclusión; «Configurar la marca» salió a CU-19 y la conexión de WhatsApp a CU-20; se agregó «Gestionar el personal de plataforma».
- **CU-12**: actores Auxiliar, Odontólogo, ADMIN y Administrador de plataforma; actor externo Correo electrónico.
- **CU-13**: el Sistema registra por webhook (Meta/WhatsApp) y el personal consulta el estado de entrega.
- **CU-14**: sin cambios de contenido; PNG regenerado.
- **CU-15**: asociaciones simétricas de Auxiliar, Odontólogo y ADMIN con el perfil; «Consultar la ficha pública del odontólogo» asociada al Paciente.
- **CU-16**: actor ADMIN por generalización; incluye «Definir la duración (5–480 min)».
- **CU-17**: «Desactivar o reactivar la cuenta» y «Restablecer el MFA» solo ADMIN; «Agregar odontólogo/auxiliar» Auxiliar (y ADMIN por herencia).
- **CU-18** (nuevo): «Proteger los datos personales (RF16)» — el caso del paciente incluye la autorización de tratamiento de datos y WhatsApp y la consulta de la política de privacidad. Exportar datos de un paciente es un caso independiente y exclusivo de ADMIN; «Eliminar mis datos» extiende CU-06.
- **CU-19** (nuevo): «Configurar la clínica» — marca (logo, favicon, colores), galería, texto de política de privacidad y horarios.
- **CU-20** (nuevo): «Conectar el WhatsApp de la clínica» — registro integrado (embedded signup), autorización con Meta y registro del número.
- **CU_General**: actor ADMIN con generalización hacia Auxiliar; actores corregidos en CU-10, CU-12 y CU-17; el personal consulta CU-13; se agregaron CU-18, CU-19 y CU-20 y el sistema externo Correo electrónico. Los casos se agrupan en cuatro vistas del mismo sistema. Los actores con el mismo nombre representan el mismo rol; cada asociación es una línea recta independiente.

Nota de trazabilidad: las asociaciones de los actores se dibujan contra el caso de uso base, no contra los casos incluidos (por ejemplo, «Solicitar el enlace de recuperación» se alcanza desde CU-12). Es la práctica UML habitual y evita líneas que cruzan el diagrama.

Todos los PNG se regeneraron con draw.io 32.8.0 (`drawio -x -f png -b 10 --no-sandbox`).
