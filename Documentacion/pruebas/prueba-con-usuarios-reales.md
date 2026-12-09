# Evidencia de prueba con usuarios reales

**Proyecto:** Villadent — Sistema Web de Agendamiento y Recordatorio de Citas
**Curso:** Ingeniería de Software II
**Integrantes:** Yenderson Josué Rangel Martínez (1127045112), Diego Andrés Becerra Bonilla (1127046551), Jesús David Leal Espinel (1094047490)
**Fecha:** 2026-12-08
**Versión:** 2.0

> Este documento es la evidencia 3 del curso: guion, consentimiento, instrumentos y formato de reporte de una prueba de aceptación con usuarios reales. Se basa en la estrategia de aceptación del plan de pruebas (ISO/IEC/IEEE 29119-3, sección 6: UAT, alfa, beta, contractual y regulatoria). No modifica el plan de pruebas ni la tabla de control de cambios. Los campos de participantes, resultados, fotos y fechas se dejan **en blanco a propósito** para que el equipo los complete a mano durante la sesión.

## 1. Objetivo

Verificar con personal real de la clínica que los flujos de cada rol se completan sin ayuda y con los resultados que el plan de pruebas espera, y recolectar evidencia firmada: consentimientos, hojas de observación, capturas sin datos de pacientes y un cuestionario de satisfacción SUS.

Objetivos específicos:

- Comprobar la aceptación de cada requisito funcional (`RF01`–`RF15`) con sus casos `CP-RFxx-nn`.
- Medir el éxito y el tiempo por tarea, y verificar la meta de usabilidad `CP-RNF02-01` (agendar en un máximo de 3 pasos, sin ayuda).
- Registrar los hallazgos en el proceso de defectos del plan (sección 12.3).

## 2. Alcance

Roles incluidos:

- **Auxiliar administrativa** (cuenta real con rol `auxiliar`).
- **Odontóloga** (cuenta real con rol `odontólogo`).
- **Paciente ficticio** (un miembro del equipo con su propio teléfono y WhatsApp).
- **Administrador de plataforma** (cuenta interna), solo si las tareas de plataforma están disponibles.

El paciente **no inicia sesión** (decisión de cambio de control 1.3): agenda desde el sitio público y gestiona su cita por el enlace personal que llega por WhatsApp.

Fuera de alcance: pruebas de carga, pruebas de penetración, migraciones y cambios de configuración de producción. Las tareas que dependen de Meta/WhatsApp se ejecutan solo si la integración está habilitada; si no, se marcan como «no ejecutada».

**Sobre RF16.** La funcionalidad de consentimiento y eliminación de datos (RF16) **no existe en el sistema actual**: no hay requisito en el plan, ni casos `CP-RF16`, ni implementación en frontend o backend. Por eso este documento **no inventa casos RF16**; la sección 7.5 la registra como funcionalidad no disponible y queda como brecha pendiente.

## 3. Participantes

| Código | Rol | Cuenta / dispositivo | Nombre | Firma |
|---|---|---|---|---|
| P1 | Auxiliar administrativa | Cuenta real con rol `auxiliar` | | |
| P2 | Odontóloga | Cuenta real con rol `odontólogo` | | |
| P3 | Paciente ficticio | Teléfono del equipo con WhatsApp | | |
| P4 | Administrador de plataforma | Cuenta interna de plataforma | | |
| F1 | Facilitador / observador | — | | |
| F2 | Segundo observador (opcional) | — | | |

En el informe solo se registran los roles y los códigos, no los nombres. Los nombres y las firmas quedan únicamente en los consentimientos.

Supuesto: se cuenta con al menos una auxiliar y una odontóloga reales y un miembro del equipo con teléfono. Si no se consiguen, se documenta la limitación y se reprograma.

## 4. Ambiente y duración

| Elemento | Valor |
|---|---|
| URL del sistema | |
| Equipo de la clínica | Computador con Chrome o Edge actualizado, sin instalar nada (`CP-RNF01-01`) |
| Teléfono | Celular del equipo con WhatsApp |
| Resolución de escritorio | 1366 × 768 |
| Resolución móvil | 360 × 640 (`CP-RNF01-02`) |
| Cuentas | `auxiliar` y `odontólogo` activas, con MFA; `PLATAFORMA` si hay tareas de plataforma |
| Duración prevista | 60–90 minutos |
| Fecha | |
| Hora | |
| Lugar | |

Supuesto: las plantillas de WhatsApp están aprobadas y el número de la clínica está conectado; si no, las tareas que dependen de mensajes quedan bloqueadas y se registran como hallazgo.

## 5. Precondiciones

- [ ] La auxiliar tiene cuenta activa con MFA.
- [ ] La odontóloga tiene cuenta activa, perfil y foto (`RF11`).
- [ ] Existe la cuenta de plataforma si se ejecutan tareas de plataforma.
- [ ] La clínica está activa, con horario, procedimientos y odontólogos cargados.
- [ ] Las plantillas de WhatsApp están aprobadas y el número de la clínica está conectado (`RF05`, `RF14`).
- [ ] El teléfono del equipo tiene WhatsApp y su línea se anota solo en la hoja de evidencia.
- [ ] Se usan datos ficticios de paciente (nombre y teléfono del equipo), nunca datos reales.
- [ ] Están impresos los consentimientos (sección 6), las hojas de observación (sección 8) y el cuestionario SUS (sección 9).
- [ ] Existe la carpeta de evidencias `Documentacion/EVIDENCIAS/` (sección 12).

## 6. Consentimiento informado

> Esta es una prueba de aceptación voluntaria, no una evaluación de desempeño. Se registrarán tiempos, observaciones, capturas de pantalla y fotografías. No se usan datos reales de pacientes: las citas son ficticias y los teléfonos son del equipo; si aparece un dato real en una captura, se elimina. La persona puede detener la prueba, negarse a una tarea o pedir que se borre su evidencia en cualquier momento. Los resultados se reportan por rol y de forma agregada; el nombre no aparece en el informe. El tratamiento de datos se enmarca en la Ley 1581 de 2012; el alcance y el texto de este consentimiento quedan pendientes de revisión legal. Declaro que leí y entendí esta información y que acepto participar.

| | Participante | Facilitador |
|---|---|---|
| Nombre | | |
| Rol | | |
| Firma | | |
| Fecha | | |

## 7. Guion de tareas por rol

Los tiempos son descriptivos; `RNF02` fija el número de pasos y la ausencia de ayuda, no un número de segundos. El umbral de respuesta es `RNF04` (< 2 s). Los textos de interfaz corresponden a la versión actual: panel del personal v5 con **Agenda**, **Reportes**, **Procedimientos** y **Personal**, rediseño del agendamiento público y recuperación/cambio de contraseña (`RF15`).

### 7.1 Auxiliar administrativa (P1)

| Tarea | RF y casos | Guion y textos de la interfaz | Resultado esperado |
|---|---|---|---|
| A1 | RF09, RF15; CP-RF09-01/02, CP-RF15-08 | Iniciar sesión en «Ingreso del personal» con correo y contraseña; completar MFA; probar una credencial incorrecta y leer el mensaje. | Entra al «Panel del personal»; con datos incorrectos ve «Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.» |
| A2 | RF02, RF08; CP-RF02-01/02/03, CP-RF08-01/03 | Registrar un paciente ficticio con nombre y teléfono del equipo; crear una cita manual. Intentar guardar sin teléfono. | La cita queda creada; sin teléfono aparece «El número de celular es obligatorio.» |
| A3 | RF03, RF07, RF08; CP-RF03-01/02, CP-RF07-04/05, CP-RF08-02 | Intentar una cita que se cruza con otra y una fuera del horario de atención. | El sistema impide el cruce y la cita fuera de horario con un mensaje claro. |
| A4 | RF01, RF08; CP-RF01-01/03, CP-RF08-01 | Abrir «Agenda», alternar «Ver día completo» y «Ocultar horas vacías», confirmar y cancelar una cita. | La agenda refleja los cambios y los estados se actualizan. |
| A5 | RF12; CP-RF12-01..08 | En «Procedimientos», crear y editar un procedimiento con duración entre 5 y 480 minutos. | Se guarda y aparece «Procedimiento guardado.» |
| A6 | RF13; CP-RF13-01..08 | En «Personal», agregar, editar, desactivar y reactivar un miembro. | Los cambios se reflejan; no se puede eliminar la propia cuenta. |
| A7 | RF10; CP-RF10-01/02/05/09/12 | En «Reportes», filtrar «Esta semana» y «Este mes», generar, exportar y descargar el PDF. | El reporte se genera y descarga en menos de 2 s. |
| A8 | RF05, RF06; CP-RF05-07, CP-RF06-05 | Abrir el enlace de gestión de una cita y verificar que funciona. | El enlace abre la cita correcta. |
| A9 | RF14; CP-RF14-14 | Revisar la marca de la clínica en la interfaz. | La marca configurada se muestra correctamente. |

### 7.2 Odontóloga (P2)

| Tarea | RF y casos | Guion y textos de la interfaz | Resultado esperado |
|---|---|---|---|
| O1 | RF09; CP-RF09-01/03 | Iniciar sesión con rol `odontólogo` e intentar abrir «Reportes». | Entra con su rol; «Reportes» responde 403 (sin permiso). |
| O2 | RF11; CP-RF11-01..07/09 | En «Mi perfil», editar datos y subir una foto JPG, PNG o WebP menor de 5 MB. | El perfil y la foto se guardan y la foto se ve en el sitio público. |
| O3 | RF01, RF08; CP-RF01-01, CP-RF08-01 | Abrir «Mi agenda» y revisar sus citas. | Ve solo sus citas del día. |
| O4 | RF06, RF08; CP-RF06-01/02/03 | Cambiar el estado de una cita (confirmar, cancelar). | El estado cambia y se refleja en la agenda. |

### 7.3 Paciente ficticio (P3)

| Tarea | RF y casos | Guion y textos de la interfaz | Resultado esperado |
|---|---|---|---|
| U1 | RF01, RNF02; CP-RF01-01, CP-RNF02-01 | Desde el sitio público, agendar una cita en «Elige tu horario» → «Tus datos» → «Confirma tu cita». | Completa la reserva en un máximo de 3 pasos y sin ayuda. |
| U2 | RF02; CP-RF02-02..10 | Verificar el número por WhatsApp; leer «Verifica tu número de celular para confirmar la cita.» e intentar confirmar sin verificar. | Con el código aparece «Número verificado»; sin verificar no se confirma la cita. |
| U3 | RF05; CP-RF05-07/01/02 | Recibir la confirmación y el recordatorio de las 18:00 y de las 08:00. | Llegan los mensajes con el enlace de gestión. |
| U4 | RF06; CP-RF06-01/02/03/05 | Abrir el enlace, usar «Confirmar asistencia», «Reprogramar» y «Cancelar». | Cada acción se refleja; al cancelar se ve «Tu cita fue cancelada.» |
| U5 | RF06, RF07; CP-RF06-06/07, CP-RF07-02 | Intentar una segunda cita activa con el mismo teléfono. | El sistema bloquea la segunda cita activa. |

### 7.4 Administrador de plataforma (P4)

| Tarea | RF y casos | Guion y textos de la interfaz | Resultado esperado |
|---|---|---|---|
| P1 | RF14; CP-RF14-12/13 | Crear una clínica y su primera auxiliar; intentar entrar a `/platform` con la cuenta de clínica. | La clínica se crea; el acceso a `/platform` responde 403. |
| P2 | RF14; CP-RF14-20/21 | Configurar un dominio personalizado y probar el host con `X-Clinic-Host`. | El dominio verificado resuelve la clínica correcta. |
| P3 | RF14; CP-RF14-22..29 | Conectar WhatsApp si Meta está disponible. | La conexión se completa o se registra «no ejecutada». |
| P4 | RF14, RF15; CP-RF14-14, CP-RF15-09/10 | Restablecer la contraseña de una cuenta y entrar con la contraseña temporal. | Aparece «Debes cambiar tu contraseña temporal.» y se obliga el cambio. |

### 7.5 Consentimiento y eliminación de datos (RF16)

| Tarea | RF | Estado | Observación |
|---|---|---|---|
| C1 | RF16 | **No ejecutada — funcionalidad no disponible** | RF16 no existe en el plan de pruebas ni en el sistema actual. No se inventan casos `CP-RF16`; queda como brecha pendiente de definición de requisito e implementación. |

## 8. Hoja de observación por tarea

| Sesión / fecha | Participante | Tarea | RF y casos | ¿Completada? (Sí/No/Parcial) | Tiempo (mm:ss) | ¿Necesitó ayuda? | Errores | Mensajes vistos | Comentarios | Evidencia (foto/captura/WhatsApp) | Observaciones |
|---|---|---|---|---|---|---|---|---|---|---|---|
| | P1 | A1 | RF09, RF15 | | | | | | | | |
| | P1 | A2 | RF02, RF08 | | | | | | | | |
| | P1 | A3 | RF03, RF07, RF08 | | | | | | | | |
| | P1 | A4 | RF01, RF08 | | | | | | | | |
| | P1 | A5 | RF12 | | | | | | | | |
| | P1 | A6 | RF13 | | | | | | | | |
| | P1 | A7 | RF10 | | | | | | | | |
| | P1 | A8 | RF05, RF06 | | | | | | | | |
| | P1 | A9 | RF14 | | | | | | | | |
| | P2 | O1 | RF09 | | | | | | | | |
| | P2 | O2 | RF11 | | | | | | | | |
| | P2 | O3 | RF01, RF08 | | | | | | | | |
| | P2 | O4 | RF06, RF08 | | | | | | | | |
| | P3 | U1 | RF01, RNF02 | | | | | | | | |
| | P3 | U2 | RF02 | | | | | | | | |
| | P3 | U3 | RF05 | | | | | | | | |
| | P3 | U4 | RF06 | | | | | | | | |
| | P3 | U5 | RF06, RF07 | | | | | | | | |
| | P4 | P1 | RF14 | | | | | | | | |
| | P4 | P2 | RF14 | | | | | | | | |
| | P4 | P3 | RF14 | | | | | | | | |
| | P4 | P4 | RF14, RF15 | | | | | | | | |
| | — | C1 | RF16 | No ejecutada | — | — | Funcionalidad no disponible | — | — | — | Brecha |

## 9. Registro fotográfico por tarea

Cada foto se inserta en su celda. Los campos «Pie de foto» y «Fecha y hora» se completan a mano en la sesión. Solo se fotografían datos ficticios.

| Tarea | Foto |
|---|---|
| A1 | «[Insertar foto: pantalla de «Ingreso del personal» con el mensaje de credencial incorrecta]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A2 | «[Insertar foto: formulario de paciente con el mensaje «El número de celular es obligatorio.»]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A3 | «[Insertar foto: aviso de cruce de horario o de cita fuera del horario de atención]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A4 | «[Insertar foto: «Agenda» con «Ver día completo» y «Ocultar horas vacías»]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A5 | «[Insertar foto: «Procedimientos» con el mensaje «Procedimiento guardado.»]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A6 | «[Insertar foto: «Personal» con un miembro desactivado y reactivado]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A7 | «[Insertar foto: «Reportes» con el filtro «Este mes» y el PDF descargado]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A8 | «[Insertar foto: enlace de gestión de una cita abierto]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| A9 | «[Insertar foto: marca de la clínica en la interfaz]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| O1 | «[Insertar foto: «Reportes» con respuesta 403 para el rol `odontólogo`]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| O2 | «[Insertar foto: «Mi perfil» con la foto cargada]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| O3 | «[Insertar foto: «Mi agenda» con las citas del odontólogo]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| O4 | «[Insertar foto: cambio de estado de una cita]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| U1 | «[Insertar foto: los 3 pasos del agendamiento público]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| U2 | «[Insertar foto: mensaje «Verifica tu número de celular para confirmar la cita.» y «Número verificado»]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| U3 | «[Insertar foto: WhatsApp con la confirmación y el recordatorio]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| U4 | «[Insertar foto: «Tu cita» con «Confirmar asistencia», «Reprogramar» y «Cancelar»]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| U5 | «[Insertar foto: bloqueo de una segunda cita activa]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| P1 | «[Insertar foto: creación de una clínica en la plataforma]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| P2 | «[Insertar foto: dominio personalizado resuelto con `X-Clinic-Host`]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| P3 | «[Insertar foto: conexión de WhatsApp o pantalla de funcionalidad no disponible]»<br>**Pie de foto:**<br>**Fecha y hora:** |
| P4 | «[Insertar foto: mensaje «Debes cambiar tu contraseña temporal.»]»<br>**Pie de foto:**<br>**Fecha y hora:** |

## 10. Cuestionario de satisfacción (SUS)

Se aplica al finalizar cada participante. Escala de 1 (muy en desacuerdo) a 5 (muy de acuerdo).

| # | Ítem | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | Creo que me gustaría usar este sistema con frecuencia. | | | | | |
| 2 | Encontré el sistema innecesariamente complejo. | | | | | |
| 3 | Creo que el sistema fue fácil de usar. | | | | | |
| 4 | Creo que necesitaría ayuda de una persona técnica para usar este sistema. | | | | | |
| 5 | Encontré las funciones del sistema bien integradas. | | | | | |
| 6 | Creo que hubo demasiada inconsistencia en el sistema. | | | | | |
| 7 | Imagino que la mayoría de la gente aprendería a usar este sistema muy rápido. | | | | | |
| 8 | Encontré el sistema muy difícil de usar. | | | | | |
| 9 | Me sentí muy seguro al usar el sistema. | | | | | |
| 10 | Necesité aprender muchas cosas antes de poder usar el sistema. | | | | | |

Preguntas abiertas:

1. ¿Qué fue lo más fácil de hacer?
2. ¿Qué fue lo más difícil o confuso?
3. ¿Qué cambiaría del sistema?

Cálculo: a los ítems impares se les resta 1; a los pares se les resta de 5; se suman los 10 resultados y se multiplican por 2,5. Un SUS mayor que 68 se considera por encima del promedio. Fuente: Brooke (1996) y Bangor, Kortum y Miller (2009); la traducción al español es una adaptación del equipo y debe validarse.

## 11. Cómo calcular y reportar

| Métrica | Fórmula o criterio |
|---|---|
| Tasa de éxito por tarea | Tareas completadas / tareas intentadas |
| Tasa de éxito global | Tareas completadas / total de tareas |
| Tiempo promedio | Promedio de los tiempos registrados |
| Cumplimiento de RNF02 | Agendamiento público en ≤ 3 pasos y sin ayuda (`CP-RNF02-01`) |
| Tiempo de respuesta | Comparar con RNF04 (< 2 s) |
| SUS | Cálculo de la sección 10; referencia > 68 |
| Hallazgos | Conteo por severidad |

El plan no fija un tiempo máximo por tarea; solo el número de pasos y la ausencia de ayuda. No se inventan umbrales de tiempo.

### 11.1 Plantilla de resultados

| Tarea | Participante | ¿Completada? | Tiempo | ¿Ayuda? | Hallazgo |
|---|---|---|---|---|---|
| | | | | | |

| Indicador | Valor | Meta |
|---|---|---|
| Tasa de éxito global | | — |
| Tareas públicas en ≤ 3 pasos (RNF02) | | Cumple |
| Tiempo de respuesta (RNF04) | | < 2 s |
| SUS | | > 68 |
| Defectos críticos y altos | | 0 |

Conclusión de la sesión: ______________________________________________

## 12. De los hallazgos al proceso de defectos

Formato sugerido (Jira o planilla equivalente):

- **ID:** `DEF-007`
- **Caso:** `CP-RFxx-nn`
- **Título:**
- **Severidad:** Crítica / Alta / Media / Baja
- **Prioridad:**
- **Pasos:**
- **Resultado esperado / obtenido:**
- **Ambiente:** navegador, sistema operativo, build
- **Evidencia:**
- **Estado:** Nuevo → Asignado → Corregido → Verificado → Cerrado (o Reabierto)
- **Responsable:**

Un defecto solo se cierra después de que QA vuelve a ejecutar el caso. No se editan la tabla de control de cambios ni las secciones 13 y 14 del plan de pruebas.

## 13. Lista de verificación de evidencias

- [ ] Consentimientos firmados.
- [ ] Fotos sin datos reales de pacientes.
- [ ] Capturas con el nombre `A1_P1_2026-12-__.png`.
- [ ] Mensajes de WhatsApp del número del equipo.
- [ ] Hojas de observación completas.
- [ ] Cuestionarios SUS.
- [ ] Registro de defectos.
- [ ] Resumen de la sesión.

Almacenamiento: `Documentacion/EVIDENCIAS/`, en la subcarpeta `2026-12-uat/` con `consentimientos/`, `capturas/`, `hojas/` y `cuestionarios/`. No se borran ni se sobrescriben las evidencias existentes (`Audio_Entrevista.ogg`, `Preguntas_Entrevista.pdf` de la entrevista de 2026-09).
