# Informe de CMMI aplicado al proyecto AgendaPro

**Autoevaluación académica de madurez de procesos**

| Dato | Valor |
| --- | --- |
| Proyecto | AgendaPro (antes Villadent) — SaaS multiclínica de agendamiento odontológico y recordatorios por WhatsApp |
| Primer cliente | Centro Odontológico Villadent |
| Asignatura | Ingeniería de Software II |
| Docente | Fanny Casadiego Chiquillo |
| Integrantes | Rangel Martínez Yenderson Josué (1127045112); Becerra Bonilla Diego Andrés (1127046551); Leal Espinel Jesús David (1094047490) |
| Programa | Ingeniería de Sistemas — Universidad de Pamplona, Villa del Rosario |
| Fecha | 8 de diciembre de 2026 |
| Versión del informe | 1.0 |
| Alcance de la valoración | Repositorio y documentación del proyecto con corte al 8 de diciembre de 2026 |

---

## 1. Introducción

### 1.1 Qué es CMMI

Capability Maturity Model Integration (CMMI) es un conjunto de buenas prácticas
que permite a una organización medir y mejorar su capacidad para desarrollar
productos y servicios. Nació en el Software Engineering Institute (SEI) de la
Universidad Carnegie Mellon por encargo del Departamento de Defensa de Estados
Unidos, para evaluar la calidad y la capacidad de sus contratistas de software, y
hoy es mantenido por el CMMI Institute, parte de ISACA desde 2016
(CMMI Institute, *What is CMMI?*).

El modelo no prescribe un ciclo de vida ni una metodología concreta: describe
**qué** prácticas conviene institucionalizar para obtener resultados
predecibles, y deja a la organización la decisión de **cómo** implementarlas. Por
eso se integra con enfoques ágiles y DevSecOps en lugar de reemplazarlos.

### 1.2 Versiones y dominios del modelo

| Etapa del modelo | Referencia | Rasgo principal |
| --- | --- | --- |
| CMMI para Desarrollo (CMMI-DEV) v1.3 | SEI, 2010 (CMU/SEI-2010-TR-033) | 22 áreas de proceso agrupadas en niveles de madurez 1 a 5 |
| CMMI V2.0 | CMMI Institute, 2018 | Cambio de áreas de proceso a *practice areas*; enfoque en resultados y desempeño |
| CMMI V3.0 | ISACA, abril de 2023 | Ocho dominios integrados: Development, Services, Suppliers, People, Data, Safety, Security y Virtual |

Este informe usa como referencia principal **CMMI para Desarrollo v1.3 en
representación escalonada**, porque su catálogo de áreas de proceso permite
mapear con precisión cada práctica contra artefactos concretos del repositorio,
y porque es la versión que se estudia en el curso. Cuando una práctica cambió de
nombre en V2.0/V3.0 se indica la equivalencia. Los niveles de madurez y de
capacidad citados provienen de la descripción vigente del CMMI Institute
(*CMMI Levels of Capability and Performance*) y de la guía rápida del modelo de
ISACA.

### 1.3 Representación escalonada y representación continua

CMMI ofrece dos formas de organizar las mismas buenas prácticas:

- **Escalonada (staged):** agrupa las áreas de proceso en **niveles de madurez**.
  Cada nivel exige que las áreas del nivel anterior estén institucionalizadas; la
  organización se evalúa como un todo. Es la representación usada en este
  informe.
- **Continua (continuous):** evalúa **niveles de capacidad** área por área, con
  independencia entre ellas. Permite mejorar un proceso aislado sin esperar al
  resto de la organización.

### 1.4 Niveles de madurez y niveles de capacidad

| Nivel de madurez | Nombre | Descripción |
| --- | --- | --- |
| 0 | Incompleto | El trabajo puede o no completarse; no hay proceso establecido (incorporado en V2.0/V3.0) |
| 1 | Inicial | Impredecible y reactivo; el trabajo se completa, pero con retrasos y sobrecostos |
| 2 | Gestionado | Los proyectos se planifican, ejecutan, miden y controlan a nivel de proyecto |
| 3 | Definido | Proactivo; existen estándares organizacionales que guían el trabajo |
| 4 | Cuantitativamente gestionado | La organización es dirigida por datos, con objetivos cuantitativos de desempeño |
| 5 | En optimización | Mejora continua institucionalizada y capacidad de adaptación al cambio |

Los **niveles de capacidad** (0 a 3: incompleto, inicial, gestionado, definido)
aplican a una práctica o área de proceso individual y son la unidad de medida de
la representación continua.

### 1.5 Alcance y límites de este informe

Este documento es una **autoevaluación académica**. No es una appraisal formal
ni sustituye una evaluación SCAMPI (Standard CMMI Appraisal Method for Process
Improvement) conducida por un *Lead Appraiser* certificado; por tanto, **no
otorga ni certifica ningún nivel de madurez**. Su propósito es identificar, con
evidencia verificable del repositorio, qué prácticas del modelo están
institucionalizadas, cuáles son parciales y qué acciones concretas acercarían al
equipo a un nivel 2 consolidado.

La valoración cubre el trabajo de un equipo de tres personas sobre un único
producto, durante aproximadamente tres meses de calendario (primer commit el 9 de
septiembre de 2026; corte de evidencia el 8 de diciembre de 2026). Al ser una
sola unidad organizacional y un solo proyecto, varias áreas del modelo se
manifiestan de forma implícita; el informe lo señala en cada caso en lugar de
inflar la valoración.

---

## 2. Método de autoevaluación

1. **Selección de áreas de proceso.** Se tomaron las siete áreas del nivel 2 de
   CMMI-DEV v1.3 y las once del nivel 3 que tienen manifestación observable en un
   proyecto de desarrollo de software de este tamaño.
2. **Recolección de evidencia.** Antes de valorar, se recolectó evidencia real
   del repositorio: historial de Git (753 commits), historial de GitHub
   (120 *pull requests*, todas fusionadas, cero abiertas), los tres flujos de
   GitHub Actions, el plan de pruebas, la tabla de control de cambios, las 38
   migraciones Flyway, el cronograma y el presupuesto del proyecto, la carpeta de
   evidencias no funcionales y la documentación técnica de `Desarrollo/docs/`.
   Los conteos se obtuvieron con búsquedas sobre los archivos; **no se ejecutaron
   las suites de prueba** durante esta valoración.
3. **Contraste práctica por práctica.** Para cada área se identificó la práctica
   específica del modelo que la evidencia respalda y se registró la ruta, el
   número de PR o el documento que la soporta.
4. **Calificación.** Cada área recibió una de tres valoraciones:

| Valoración | Criterio aplicado |
| --- | --- |
| **Satisfecho** | Existe evidencia verificable de las prácticas genéricas y específicas del área, aplicada de forma consistente durante el proyecto |
| **Parcial** | La práctica existe y deja evidencia, pero falta institucionalización, registro sistemático o cobertura completa del área |
| **No satisfecho** | No hay evidencia de la práctica, o la evidencia es anecdótica |
| **No aplicable** | El área no tiene objeto en el contexto del proyecto, con justificación explícita |

5. **Estimación del nivel.** Con las valoraciones anteriores se estimó el nivel de
   madurez alcanzado aplicando la regla escalonada: un nivel se alcanza solo si
   **todas** sus áreas aplicables están satisfechas.

---

## 3. Contexto del proyecto evaluado

AgendaPro es un SaaS multiclínica para agendamiento de citas odontológicas y
recordatorios por WhatsApp. El paciente agenda desde el sitio público de su
clínica sin crear cuenta; el personal (roles `auxiliar` y `odontólogo`) opera un
panel autenticado con verificación de correo, segundo factor TOTP y una matriz de
permisos por rol y endpoint. El producto evolucionó desde un prototipo de una sola
clínica (Centro Odontológico Villadent, sembrado por la migración
`V10__clinics.sql`) hacia un modelo multiinquilino resuelto por host.

Datos verificables del repositorio al corte:

| Indicador | Valor observado | Fuente |
| --- | --- | --- |
| Commits totales | 753, desde el 9 de septiembre de 2026 | `git log` |
| Commits con Conventional Commits | 569 de 753 (76 %) | `git log --format=%s` |
| *Pull requests* | 120, todas fusionadas, 0 abiertas | `gh pr list` |
| Issues registradas en GitHub | 0 | `gh issue list` |
| Pruebas de backend | 958 anotaciones `@Test` en 182 archivos | búsqueda en `Desarrollo/backend` |
| Pruebas de frontend | 1043 casos `it(`/`test(` en 100 archivos `*.spec.ts` | búsqueda en `Desarrollo/frontend` |
| Pruebas E2E | 43 casos `test(` en 15 especificaciones Playwright | `Desarrollo/frontend/e2e` |
| Migraciones de base de datos | 38 (V1 a V38) | `db/migration` |
| Casos de prueba del plan | 352 referencias `CP-RFxx-nn` / `CP-RNFxx-nn` | Plan de pruebas v1.3 |
| Cambios versionados | 122 filas en la tabla de control de cambios (0.1 a 2.13) | Tabla de control de cambios |
| Filas del cronograma | 84 (56 de cronograma y 28 de presupuesto) | `Actividades/Villadent-cronograma.md` |

---

## 4. Áreas de proceso del nivel 2 (Gestionado)

Resumen de la valoración:

| Área | Nombre | Valoración |
| --- | --- | --- |
| REQM | Gestión de requisitos | Satisfecho |
| PP | Planificación de proyectos | Satisfecho |
| PMC | Monitoreo y control de proyectos | Parcial |
| SAM | Gestión de acuerdos con proveedores | No aplicable |
| MA | Medición y análisis | Satisfecho |
| PPQA | Aseguramiento de la calidad del proceso y del producto | Parcial |
| CM | Gestión de la configuración | Satisfecho |

### 4.1 REQM — Gestión de requisitos

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Gestionar los requisitos del producto y de los componentes del proyecto, e identificar inconsistencias entre ellos y los planes de trabajo |
| **Prácticas en el proyecto** | Los requisitos funcionales RF01–RF15 y no funcionales RNF01–RNF04 están definidos y cada uno tiene casos de prueba asociados con identificador trazable; todo cambio de alcance o de requisito se registra en la tabla de control de cambios antes de continuar el trabajo, con autor identificado |
| **Evidencia concreta** | `Documentacion/pruebas/Actividad módulo 2_Plan de pruebas.docx` (v1.3, ISO/IEC IEEE 29119-3) con la matriz de trazabilidad de la sección 13; `Documentacion/pruebas/Actividad módulo 2_Tabla Control de cambios y versiones.docx` (122 filas, 0.1 a 2.13, con regla de autoría del cambio); PR #118 (casos de prueba y control de cambios 2.9–2.13); PR #115 (especificación RBAC ligera); `Desarrollo/docs/b13-embedded-signup-spec.md`; `Documentacion/EVIDENCIAS/Preguntas_Entrevista.pdf` y `Audio_Entrevista.ogg` como fuente primaria del cliente |
| **Valoración** | **Satisfecho.** Existe identificación de requisitos, trazabilidad hasta casos de prueba y control de cambios con historial y responsable. La debilidad es que la matriz de trazabilidad sigue con filas «Pendiente» en su estado de ejecución; eso afecta a la validación, no a la gestión del cambio de requisitos |

### 4.2 PP — Planificación de proyectos

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Establecer y mantener planes que definan el alcance, las estimaciones, los recursos, el cronograma y los riesgos del proyecto |
| **Prácticas en el proyecto** | Estimación de esfuerzo por tarea y por persona, cronograma con dependencias y ruta crítica, presupuesto separado en honorarios y operación, registro de riesgos inicial (R-01 a R-04), identificación de interesados (la clínica) y plan de datos con datos ficticios para las pruebas |
| **Evidencia concreta** | `Actividades/Villadent-cronograma.md` y `Actividades/Villadent.pod` (ProjectLibre: 84 filas, 584 h de línea base, 968 h de esfuerzo equivalente sin IA, 234,75 h humanas, tope de 8 h por persona y día sin sobreasignación); `Actividades/Villadent-presupuesto.md` (26 092 937 COP con contingencia del 10 %, supuestos y límites explícitos); registro de riesgos incorporado en la versión 0.3 de la tabla de control de cambios; plan de pruebas, secciones 8 (ambiente y datos) y 10 (cronograma de pruebas) |
| **Valoración** | **Satisfecho.** El plan es explícito, cuantificado y auditable; la reestimación está documentada con su justificación en lugar de ocultarse. La desviación de cuatro días hábiles frente al límite del 15/12 se registra en el propio cronograma y se trata en PMC |

### 4.3 PMC — Monitoreo y control de proyectos

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Proporcionar entendimiento del avance del proyecto para que se tomen acciones correctivas cuando el desempeño se desvía del plan |
| **Prácticas en el proyecto** | Seguimiento del avance por *pull request* y por commit; el cronograma se reabre y se vuelve a proyectar con fecha de corte (02/12/2026) y se documenta el desfase; los defectos abiertos se planifican como tareas con fecha y responsable (por ejemplo, la corrección del 503 en `POST /api/v1/public/phone-verifications`); la integración continua actúa como control de calidad en cada PR |
| **Evidencia concreta** | `Actividades/Villadent-cronograma.md` (sección «Trabajo restante y límite de entrega» con fechas, responsables y predecesoras; tabla de verificación con resultados observados); 120 PR fusionadas como registro de avance integrado; `.github/workflows/ci.yml` como puerta obligatoria previa a la fusión; tabla de control de cambios con 122 versiones fechadas |
| **Valoración** | **Parcial.** El monitoreo existe y produce acciones correctivas reales, pero no hay un registro periódico de revisión de avance (acta o informe de estado con periodicidad definida) que documente desviaciones, decisiones y acciones de forma sistemática. Hoy el control es implícito en el flujo de PR y en la actualización del cronograma |

### 4.4 SAM — Gestión de acuerdos con proveedores

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Gestionar la adquisición de productos y servicios de proveedores para integrarlos correctamente al proyecto |
| **Prácticas en el proyecto** | No se adquieren componentes de software desarrollados por terceros: todo el código del producto es propio y el resto de dependencias son bibliotecas de código abierto con gestor de dependencias (`pnpm`, Gradle). Los servicios de plataforma (AWS, Vercel, Cloudinary, WhatsApp Cloud API, Doppler, GHCR) se documentan como decisiones de arquitectura con su plan y su costo, y se protegen con los límites del plan gratuito |
| **Evidencia concreta** | `Desarrollo/docs/despliegue-produccion.md` (arquitectura, costos y cobertura, alternativas evaluadas incluida Azure for Students); `Desarrollo/docs/pipeline-ci-cd.md` (secretos y variables, GHCR, runner ARM64, alternativas evaluadas, supuestos y límites); `Actividades/Villadent-presupuesto.md` (AWS Free plan con objetivo de USD 0 y prohibición de desplegar en plan de pago; WhatsApp Cloud API a USD 0,0008 por mensaje entregado); `Desarrollo/deploy/aws/agendapro-free-tier.yaml`; PR #96 y PR #98 |
| **Valoración** | **No aplicable**, con reserva. El área presupone proveedores que entregan componentes del producto; aquí no existen. Si se decidiera tratar los servicios de plataforma como proveedores, la valoración sería **Parcial**: hay evaluación de alternativas, control de costos y documentación de límites, pero no un registro formal de acuerdos, niveles de servicio ni planes de contingencia por proveedor |

### 4.5 MA — Medición y análisis

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Desarrollar y sostener la capacidad de medición para apoyar las necesidades de información del proyecto |
| **Prácticas en el proyecto** | Objetivos de medición derivados de los requisitos no funcionales y del modelo ISO/IEC 25010 (rendimiento, seguridad, compatibilidad, accesibilidad); umbrales explícitos por caso (por ejemplo, p95 y ausencia de turnos duplicados); recolección con herramientas y artefactos conservados; análisis con veredicto PASS documentado; medición de esfuerzo y costo del proyecto |
| **Evidencia concreta** | `Documentacion/pruebas/evidencias-no-funcionales/README.md` con resultados y veredicto por caso: `CP-RNF04-02` p95 19,94 ms con 0 fallos en 11 922 solicitudes; `CP-RNF04-03` rampa 20→200 con p95 máximo 87,01 ms y 16 450 citas sin duplicados; `CP-RNF04-04` ráfaga p95 7,63 ms; `CP-RNF04-05` volumen de 4000 citas con agenda en 76,59 ms; `CP-RNF04-06` *soak* de 2 h con 0 fallos en 17 967 solicitudes y memoria estable; artefactos `rnf04-0*.json/txt` y `rnf04-06-soak-memory.csv`; `Desarrollo/perf/` (scripts k6 y `run.sh`); `scripts/monitor/health-monitor.sh` y `summary.sh` (disponibilidad de lunes a sábado en horario de atención); cobertura JaCoCo en el job de backend de `ci.yml` |
| **Valoración** | **Satisfecho.** Hay objetivos de medición, umbrales, instrumentos reproducibles y análisis publicado con veredicto. La limitación es que las cifras son evidencia histórica de un entorno aislado y no un acuerdo de nivel de servicio vigente, lo que el propio documento advierte |

### 4.6 PPQA — Aseguramiento de la calidad del proceso y del producto

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Proporcionar a las personas y a la dirección una visión objetiva de los procesos y de los productos de trabajo |
| **Prácticas en el proyecto** | Evaluación objetiva del producto mediante pruebas automatizadas en tres niveles (unidad, integración con Testcontainers, extremo a extremo con Playwright) y reglas de arquitectura con ArchUnit; criterios de entrada y salida definidos en el plan de pruebas; verificación de cabeceras de seguridad con `pnpm verify:csp`; revisión por pares en cada *pull request* con CI obligatorio |
| **Evidencia concreta** | `.github/workflows/ci.yml` (tres jobs: backend con `./gradlew check` y ArchUnit, frontend con pruebas y `verify:csp`, E2E con Playwright; artefactos de prueba y cobertura; tiempo límite por job); plan de pruebas, sección 6 (estrategia) y sección 7 (criterios de entrada, salida, suspensión y reanudación); PR #72 (ArchUnit y suites E2E en verde); `Desarrollo/security/` (ZAP y análisis estático) |
| **Valoración** | **Parcial.** La evaluación objetiva del producto es fuerte y automatizada, pero no hay un plan de aseguramiento de la calidad con auditorías periódicas del proceso ni un registro de no conformidades con su seguimiento. La calidad se garantiza por automatización, no por un proceso de PPQA institucionalizado |

### 4.7 CM — Gestión de la configuración

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Establecer y mantener la integridad de los productos de trabajo y de sus versiones a lo largo del ciclo de vida |
| **Prácticas en el proyecto** | Identificación de elementos de configuración (código, migraciones, documentos, plantillas); control de versiones con Git y una sola rama de integración (`main`); cambios integrados exclusivamente por *pull request* con CI en verde y protección de rama; convención de mensajes (Conventional Commits, 76 % del historial); versionado de la base de datos con Flyway; versionado documental con 122 filas fechadas y autor identificado; automatización del registro de cambios tras cada commit |
| **Evidencia concreta** | `CLAUDE.md` (flujo de Git: rama desde `main` actualizada, PR siempre contra `main`, verificación de estado antes de publicar, numeración de migraciones Flyway); `.github/workflows/ci.yml` y `.github/workflows/deploy.yml`; 38 migraciones en `Desarrollo/backend/src/main/resources/db/migration`; PR #43 (corrección de una migración V20 duplicada); tabla de control de cambios, sección de reglas, con `scripts/change-log/record_change.py`, `.claude/hooks/after_commit.py` y `.opencode/plugins/change-log.js`; README raíz, sección «Flujo de trabajo» |
| **Valoración** | **Satisfecho.** La configuración está identificada, controlada y versionada, con reglas escritas y automatización que las sostiene. Falta una auditoría de configuración formal (verificación periódica de que lo versionado coincide con lo entregado), que se propone en el plan de mejora |

---

## 5. Áreas de proceso del nivel 3 (Definido) con manifestación en el proyecto

En un equipo de tres personas sobre un solo producto, varias áreas del nivel 3 se
manifiestan de forma incipiente. Se valoran solo las que tienen evidencia
observable.

| Área | Nombre | Valoración |
| --- | --- | --- |
| RD | Desarrollo de requisitos | Satisfecho |
| TS | Solución técnica | Satisfecho |
| PI | Integración del producto | Satisfecho |
| VER | Verificación | Satisfecho |
| VAL | Validación | Parcial |
| OPF | Enfoque en procesos de la organización | Parcial |
| OPD | Definición de procesos de la organización | Satisfecho |
| OT | Formación organizacional | Satisfecho |
| IPM | Gestión integrada de proyectos | Parcial |
| RSKM | Gestión de riesgos | Parcial |
| DAR | Análisis y resolución de decisiones | Parcial |

### 5.1 RD — Desarrollo de requisitos

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Producir y analizar los requisitos del cliente, del producto y de los componentes |
| **Prácticas en el proyecto** | Requisitos elicitados con la clínica (entrevista grabada y cuestionario), traducidos a casos de uso y a requisitos funcionales y no funcionales; análisis de requisitos por dominio (multiinquilinidad, RBAC, verificación de correo, segundo factor); especificaciones técnicas por funcionalidad antes de implementar |
| **Evidencia concreta** | `Documentacion/EVIDENCIAS/Preguntas_Entrevista.pdf`, `Audio_Entrevista.ogg`; `Documentacion/DiagramaCasosDeUso/` y casos de uso CU-01 a CU-10 (tabla de control de cambios, versión 0.2); `Documentacion/PROYECTO_JOSUE_DIEGO_JESUS.docx`; `Desarrollo/docs/saas-multi-tenant-spec.md`, `saas-contrato-6.0.md`, `Especificación Técnica RBAC Ligero.md`, `b13-embedded-signup-spec.md`, `spec-mejoras-*.md`; PR #25, #74, #115 |
| **Valoración** | **Satisfecho.** Los requisitos se derivan de una fuente primaria, se especifican antes de construir y se someten a análisis de consistencia con el modelo de datos y la arquitectura |

### 5.2 TS — Solución técnica

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Diseñar, desarrollar e implementar soluciones que satisfagan los requisitos |
| **Prácticas en el proyecto** | Arquitectura documentada (frontend, API, PostgreSQL, almacenamiento de imágenes, mensajería); decisiones tecnológicas con alternativas evaluadas; diseño de datos con migraciones incrementales; diseño de interfaces con criterios de accesibilidad y de experiencia; documentación de la arquitectura de despliegue y de sus límites |
| **Evidencia concreta** | `Desarrollo/backend/docs/development-prompt.md` (arquitectura, dependencias, modelo de datos, convenciones y orden de trabajo); `Desarrollo/docs/pipeline-ci-cd.md` (diagrama del flujo, jobs, secretos, runner ARM64, anexo de alternativas); `Desarrollo/docs/despliegue-produccion.md` (arquitectura, pasos 4 a 12, rollback, anexo de alternativas); `Desarrollo/backend/docs/clinic-domain-release.md`, `reminder-confirmation-spec.md`; 38 migraciones Flyway; PR #70 (multiinquilinidad por host), #77 (Embedded Signup), #107 (Sentry), #108 (Doppler) |
| **Valoración** | **Satisfecho.** El diseño está documentado, las decisiones se justifican con alternativas y el modelo de datos evoluciona por migraciones versionadas |

### 5.3 PI — Integración del producto

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Ensamblar los componentes del producto y asegurar que, integrados, funcionan como un todo |
| **Prácticas en el proyecto** | Integración continua de cada *pull request* contra `main`; entorno de integración reproducible con Docker Compose (dos clínicas de prueba, API, web y buzón de correo); pruebas E2E sobre el ensamblaje completo; despliegue continuo con verificación de que la imagen se construyó desde la punta de `main` ya probada; validación de salud, prueba de humo y rollback automático en la máquina de producción |
| **Evidencia concreta** | `.github/workflows/ci.yml` (job `e2e` con `./Desarrollo/e2e/run.sh`); `Desarrollo/e2e/run.sh` y `docker-compose` asociado; `.github/workflows/deploy.yml` (verificación de la punta de `main`, imagen `linux/arm64`, GHCR); `Desarrollo/deploy/auto-deploy.sh` (sondeo cada 5 minutos, validación de salud, prueba de humo y rollback) con sus pruebas en `Desarrollo/deploy/tests/auto-deploy-test.sh`; PR #98, #95 |
| **Valoración** | **Satisfecho.** La integración es frecuente, automatizada y verificada sobre el ensamblaje real, incluido un mecanismo de recuperación ante un despliegue defectuoso |

### 5.4 VER — Verificación

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Verificar que los productos de trabajo cumplen sus requisitos especificados |
| **Prácticas en el proyecto** | Verificación en tres niveles (unidad, integración con Testcontainers contra PostgreSQL real, extremo a extremo con tres motores de navegador); reglas de arquitectura ejecutables; revisión por pares en cada PR; puerta de cobertura; verificación de cabeceras de seguridad; verificación de que las pruebas se escriben antes del código en los requisitos cubiertos |
| **Evidencia concreta** | 958 `@Test` en 182 archivos de backend; 1043 casos en 100 archivos `*.spec.ts` de frontend; 43 casos E2E en 15 especificaciones (`rf01-availability`, `rf02-patient`, `rf03-availability`, `rf06-manage`, `rf07-booking`, `rf08-manual`, `rf09-access`, `rf10-reports`, `rf13-email-verification`, `rf14-embedded-signup`, `rf14-multitenant`, `rf15-password-recovery`, `rnf01-compatibility`, `rnf02-accessibility`, `security-headers`); `.github/workflows/ci.yml`; `CLAUDE.md` (política de prueba primero y nombres con identificador de caso); PR #72 |
| **Valoración** | **Satisfecho.** Es la práctica más madura del proyecto: la verificación es automática, obligatoria y rastreable hasta el identificador del caso de prueba |

### 5.5 VAL — Validación

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Demostrar que el producto, en su entorno previsto, cumple el uso para el que fue pensado |
| **Prácticas en el proyecto** | Entrevista con la clínica para entender el proceso real; kit de prueba con usuarios reales; borrador de protocolo de prueba con usuarios reales; validación funcional manual prevista en el plan; capacitación al personal planificada antes de la puesta en marcha |
| **Evidencia concreta** | `Documentacion/EVIDENCIAS/Preguntas_Entrevista.pdf`; PR #93 (kit de prueba con usuarios reales y revisión de casos de uso); `Documentacion/pruebas/prueba-con-usuarios-reales.md`; plan de pruebas, secciones 12 (casos con nivel `M` para ejecución manual) y 14 (informe de resultados, aún sin diligenciar); `Actividades/Villadent-cronograma.md`, tarea 33 (capacitación al personal) |
| **Valoración** | **Parcial.** Existe el diseño de la validación y el contacto con el usuario, pero **no hay resultados de validación registrados**: el informe de resultados del plan sigue vacío y la capacitación y la puesta en marcha están planificadas para el 18–21 de diciembre. Es la brecha más importante del nivel 3 |

### 5.6 OPF — Enfoque en procesos de la organización

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Planificar e implementar mejoras de proceso basadas en la comprensión de las fortalezas y debilidades de los procesos |
| **Prácticas en el proyecto** | El equipo corrige su forma de trabajo a partir de incidentes reales y deja la corrección escrita como regla; ejemplo: la duplicación de una migración Flyway se corrigió y se convirtió en regla de numeración; conflictos de PR apilados se convirtieron en reglas de flujo de Git; el registro de cambios se automatizó con un gancho |
| **Evidencia concreta** | `CLAUDE.md` (reglas de flujo de Git y de pruebas, con la razón de cada regla); PR #43 (migración duplicada); `.claude/hooks/after_commit.py` y `.opencode/plugins/change-log.js`; `scripts/change-log/record_change.py` |
| **Valoración** | **Parcial.** La mejora ocurre y se documenta, pero es reactiva: no hay un ciclo planificado de evaluación de procesos con objetivos, indicadores y acciones de mejora revisadas periódicamente |

### 5.7 OPD — Definición de procesos de la organización

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Establecer y mantener un conjunto usable de activos de proceso de la organización |
| **Prácticas en el proyecto** | Existe un conjunto de activos de proceso: instrucciones para agentes y personas, guía de desarrollo del backend, plantillas de documentos, guías operativas de despliegue, rendimiento, seguridad y monitoreo, y reglas de trabajo con su justificación; los activos viven en el repositorio y se versionan con el código |
| **Evidencia concreta** | `CLAUDE.md`; `Desarrollo/backend/docs/development-prompt.md`; `Desarrollo/perf/README.md`, `Desarrollo/security/README.md`, `Desarrollo/security/sast/README.md`, `Desarrollo/security/zap/README.md`, `scripts/monitor/README.md`; `Desarrollo/docs/*.md` (17 documentos); `Documentacion/README.md` como índice; `Actividades/README.md` |
| **Valoración** | **Satisfecho.** El conjunto de activos es amplio, indexado y versionado. La debilidad es la ausencia de un propietario y de un ciclo de revisión formal de cada activo, que se propone en el plan de mejora |

### 5.8 OT — Formación organizacional

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Desarrollar las habilidades y el conocimiento del personal para desempeñar sus roles con eficacia |
| **Prácticas en el proyecto** | Documentación de incorporación y de arquitectura que permite a un integrante nuevo entender el sistema; reparto explícito de roles (desarrollo, liderazgo técnico y UI/UX, DevOps y QA); materiales de exposición y guiones de prueba que sirven de formación; guías operativas paso a paso para tareas que solo domina un rol |
| **Evidencia concreta** | README raíz (tabla de integrantes y roles); `Desarrollo/backend/docs/development-prompt.md` (orden de trabajo y convenciones); `Desarrollo/docs/despliegue-produccion.md` (paso a paso 4 a 12) y `pipeline-ci-cd.md` (configuración única del propietario y de la máquina virtual); `docs/exposicion-pruebas.md`, `docs/guion-avance-plan-de-pruebas.md`, `docs/exposicion-pruebas-verificado.md`; `scripts/monitor/README.md` |
| **Valoración** | **Satisfecho.** El conocimiento crítico está externalizado en documentos operativos, lo que reduce la dependencia de una sola persona. No hay un plan de formación con necesidades, actividades y evaluación, lo que impide considerarlo nivel 3 pleno |

### 5.9 IPM — Gestión integrada de proyectos

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Gestionar el proyecto usando el conjunto de procesos estándar de la organización |
| **Prácticas en el proyecto** | Un solo plan integrado (cronograma más presupuesto), un solo repositorio, un solo flujo de integración y una definición de terminado compartida (CI en verde y PR revisada); los roles y las dependencias entre tareas están declarados en el cronograma |
| **Evidencia concreta** | `Actividades/Villadent-cronograma.md`; `Actividades/Villadent-presupuesto.md`; `CLAUDE.md`; README raíz, sección «Flujo de trabajo»; `.github/workflows/ci.yml` |
| **Valoración** | **Parcial.** La integración del plan y del flujo es real, pero al existir un solo proyecto el área se satisface de forma implícita: no hay evidencia de adaptación de un proceso organizacional a las condiciones del proyecto, porque el proceso organizacional y el del proyecto coinciden |

### 5.10 RSKM — Gestión de riesgos

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Identificar los riesgos potenciales antes de que ocurran y planificar su mitigación |
| **Prácticas en el proyecto** | Registro inicial de riesgos R-01 a R-04; análisis de riesgos de las pruebas (probabilidad e impacto, con priorización de casos); decisiones de arquitectura tomadas para acotar riesgos concretos (plan gratuito de AWS, prohibición explícita de desplegar en plan de pago, respaldo y restauración, rollback automático, verificación de correo y segundo factor); riesgos de cronograma tratados al reabrir el plan |
| **Evidencia concreta** | Tabla de control de cambios, versión 0.3 (registro de riesgos R-01 a R-04); plan de pruebas, sección 5 (análisis de riesgos); `Actividades/Villadent-presupuesto.md` (AWS Free plan, supuestos y límites); `Desarrollo/docs/despliegue-produccion.md` (rollback, respaldos y restauración, puntos abiertos); `Desarrollo/deploy/backup-db.sh`, `auto-deploy.sh` |
| **Valoración** | **Parcial.** El equipo identifica y mitiga riesgos, y lo demuestra con decisiones concretas, pero no mantiene un registro de riesgos vivo con estado, disparador, responsable y revisión periódica |

### 5.11 DAR — Análisis y resolución de decisiones

| Aspecto | Descripción |
| --- | --- |
| **Objetivo** | Analizar las decisiones posibles y seleccionar la que mejor satisface los objetivos, con un proceso formal |
| **Prácticas en el proyecto** | Las decisiones técnicas de mayor impacto se documentan con contexto, alternativas consideradas y motivo de la elección: proveedor de nube, plataforma de despliegue del frontend, mecanismo de despliegue continuo, estrategia de multiinquilinidad, proveedor de mensajería |
| **Evidencia concreta** | `Desarrollo/docs/pipeline-ci-cd.md`, «Anexo — Alternativas evaluadas»; `Desarrollo/docs/despliegue-produccion.md`, «Anexo — Alternativas evaluadas» (incluida Azure for Students); `Desarrollo/docs/de-villadent-a-agendapro.md`, `informe-saas-multiclinica.md`; `Actividades/Villadent-presupuesto.md` (criterios de selección de servicios); PR #94 (alternativa descartada), #95, #96, #98 |
| **Valoración** | **Parcial.** Hay análisis de alternativas y justificación, pero sin criterios de evaluación explícitos ni pesos, y sin un registro de decisión con formato uniforme. El contenido es correcto; falta la formalidad del proceso |

---

## 6. Nivel de madurez estimado

Aplicando la regla escalonada —un nivel se alcanza cuando **todas** sus áreas
aplicables están satisfechas— el resultado es el siguiente:

| Nivel | Áreas aplicables | Satisfechas | Parciales | Conclusión |
| --- | ---: | ---: | ---: | --- |
| 1 — Inicial | — | — | — | **Alcanzado.** Hay producto funcionando, pero por sí solo este nivel no acredita gestión |
| 2 — Gestionado | 6 (SAM no aplica) | 4 (REQM, PP, MA, CM) | 2 (PMC, PPQA) | **No alcanzado plenamente; en consolidación (4 de 6)** |
| 3 — Definido | 11 | 6 (RD, TS, PI, VER, OPD, OT) | 5 (VAL, OPF, IPM, RSKM, DAR) | **Incipiente.** Hay prácticas institucionalizadas, pero no un proceso organizacional estándar completo |
| 4 — Cuantitativamente gestionado | 2 (OPP, QPM) | 0 | 0 | **No alcanzado.** Hay medición de producto, no de proceso con objetivos cuantitativos |
| 5 — En optimización | 2 (OID, CAR) | 0 | 0 | **No alcanzado** |

**Estimación: nivel de madurez 1 alcanzado; nivel 2 en consolidación, no
acreditable todavía; nivel 3 con prácticas incipientes en las áreas técnicas.**

La justificación es la siguiente. La organización demuestra de forma consistente
las prácticas de gestión de requisitos, planificación, medición y gestión de la
configuración, que son el núcleo operativo del nivel 2. Lo que impide declarar el
nivel 2 son dos áreas concretas: no existe una revisión periódica de avance con
registro que convierta el monitoreo implícito en control documentado (PMC), y no
hay un plan de aseguramiento de la calidad con auditorías de proceso y registro de
no conformidades (PPQA). Ambas son brechas de **registro**, no de capacidad: el
equipo ya hace el trabajo, pero no deja la evidencia que el modelo exige.

Resulta llamativo, y es una fortaleza real, que varias áreas del nivel 3 estén más
maduras que PMC y PPQA. Verificación, integración del producto y solución técnica
son de nivel 3 e incluso rozan el 4 en su dimensión de medición, porque el equipo
invirtió en automatización y documentación técnica antes que en ceremony de
gestión. Ese desequilibrio explica la estimación: **capacidad técnica alta,
institucionalización de gestión incompleta**.

---

## 7. Fortalezas

1. **Verificación automatizada y trazable.** 958 pruebas de backend, 1043 de
   frontend y 43 E2E, con nombres que incluyen el identificador del caso de
   prueba del plan. La trazabilidad requisito–caso–prueba es verificable con una
   búsqueda, no con una declaración.
2. **Gestión de la configuración con reglas escritas y automatizadas.** Una sola
   rama de integración, PR obligatoria con CI en verde, 38 migraciones
   versionadas, 122 cambios documentados con autor, y un gancho que recuerda
   registrar el cambio después de cada commit.
3. **Integración y despliegue continuos con recuperación.** El flujo verifica que
   la imagen provenga de una punta de `main` ya probada, valida salud, ejecuta una
   prueba de humo y hace rollback si falla.
4. **Medición no funcional con umbrales y artefactos.** Rendimiento, carga,
   volumen, *soak* y seguridad tienen resultados publicados con veredicto y datos
   crudos, incluida una rampa exploratoria hasta 1000 usuarios.
5. **Documentación operativa que reduce el bus factor.** Guías de despliegue,
   pipeline, rendimiento, seguridad y monitoreo, más una guía de desarrollo del
   backend, permiten que otro integrante retome el trabajo.
6. **Conocimiento del dominio obtenido de la fuente primaria.** Entrevista
   grabada, cuestionario y revisión de casos de uso con la clínica.
7. **Disciplina de costo y de restricciones.** El presupuesto distingue
   honorarios de operación, declara supuestos, prohíbe el plan de pago de AWS y
   cuantifica la contingencia.

---

## 8. Brechas

| # | Brecha | Área | Consecuencia |
| ---: | --- | --- | --- |
| 1 | No hay informe de resultados de las pruebas diligenciado ni validación con usuarios ejecutada y registrada | VAL | El producto no está demostrado en su entorno de uso; el plan queda a medias |
| 2 | No hay revisión periódica de avance con acta, desviaciones y acciones correctivas | PMC | El control depende de la memoria del equipo y del cronograma reabierto |
| 3 | No hay plan de aseguramiento de la calidad ni registro de no conformidades | PPQA | La calidad se sostiene por automatización, sin evaluación del proceso |
| 4 | El registro de riesgos no se mantiene vivo | RSKM | Los riesgos nuevos no se gestionan con disparador ni responsable |
| 5 | Las decisiones técnicas no usan criterios ni pesos uniformes | DAR | Las alternativas se comparan de forma narrativa, difícil de auditar |
| 6 | La mejora de proceso es reactiva | OPF | Se corrige lo que falla, no se planifica qué mejorar |
| 7 | No hay propietario ni ciclo de revisión de los activos de proceso | OPD | Los documentos pueden quedar obsoletos sin que nadie lo note |
| 8 | Los servicios de plataforma no tienen registro de acuerdos ni plan de contingencia | SAM (si se aplica) | Dependencia de planes gratuitos y de cuotas sin seguimiento formal |
| 9 | La matriz de trazabilidad sigue con filas «Pendiente» | REQM / VAL | La cobertura real de requisitos no está declarada |
| 10 | La desviación de cronograma de cuatro días hábiles no tiene acción correctiva registrada más allá del propio cronograma | PMC | El desfase se conoce, pero no se gestiona con un plan de recuperación explícito |

---

## 9. Plan de mejora priorizado

Las acciones se ordenan por impacto sobre la estimación de nivel y por esfuerzo.
El criterio de cierre es verificable: un artefacto concreto en el repositorio.

| # | Prioridad | Acción | Área | Criterio de cierre | Responsable | Plazo |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | Alta | Ejecutar la validación con el personal de la clínica y diligenciar las secciones 13 y 14 del plan de pruebas con resultados y evidencias | VAL / REQM | Matriz de trazabilidad sin filas «Pendiente» e informe de resultados con veredicto por caso | Diego Becerra | Antes del 17/12/2026 |
| 2 | Alta | Instaurar una revisión de avance quincenal con acta breve: avance contra cronograma, desviaciones, riesgos y acciones correctivas con responsable y fecha | PMC | Dos actas consecutivas en `Actividades/` o en `docs/` | Josué Rangel | 19/12/2026 |
| 3 | Alta | Escribir un plan de aseguramiento de la calidad con lista de verificación por tipo de producto y un registro de no conformidades | PPQA | `Desarrollo/docs/plan-calidad.md` y registro con al menos una entrada real | Jesús Leal | 19/12/2026 |
| 4 | Media | Convertir el registro de riesgos en un documento vivo con estado, disparador, responsable y fecha de revisión | RSKM | Registro actualizado con estado por riesgo y fecha de última revisión | Jesús Leal | 22/12/2026 |
| 5 | Media | Adoptar una plantilla de registro de decisión (contexto, alternativas, criterios, pesos, decisión y consecuencia) para las decisiones de arquitectura | DAR | Plantilla y al menos tres decisiones migradas | Josué Rangel | 22/12/2026 |
| 6 | Media | Realizar una retrospectiva de proceso al cierre con acciones priorizadas y seguimiento | OPF | Documento de retrospectiva con acciones y responsable | Todo el equipo | Cierre del curso |
| 7 | Baja | Nombrar un propietario por activo de proceso y fijar una revisión semestral | OPD | Índice de activos con propietario y fecha de revisión | Diego Becerra | Enero de 2027 |
| 8 | Baja | Crear un registro de proveedores de plataforma con plan, cuota, límite de costo y plan de contingencia | SAM | Registro con AWS, Vercel, Cloudinary, Meta y Doppler | Jesús Leal | Enero de 2027 |
| 9 | Baja | Incorporar una auditoría de configuración al cierre de cada entrega: verificar que lo versionado coincide con lo desplegado | CM | Acta de auditoría con diferencias y su resolución | Jesús Leal | Enero de 2027 |
| 10 | Baja | Registrar la acción correctiva del desfase de cronograma con su plan de recuperación | PMC | Sección de acciones correctivas en el cronograma | Josué Rangel | 12/12/2026 |

Las acciones 1 a 3 son las que desbloquean la declaración del nivel 2. Las
acciones 4 a 6 consolidan el nivel 3 en las áreas de gestión. Las acciones 7 a 10
son higiene de proceso para sostener lo alcanzado.

---

## 10. Conclusión

El proyecto AgendaPro presenta un perfil de madurez poco habitual para un trabajo
académico de tres meses: **capacidad técnica y de verificación de nivel 3, con una
institucionalización de gestión que aún no completa el nivel 2**. Esa asimetría no
es un defecto de capacidad sino de registro. El equipo planifica, mide, integra,
verifica y configura con evidencia abundante y reproducible; lo que falta es
convertir en documentos periódicos lo que hoy se hace de forma continua.

La estimación es **nivel 1 alcanzado y nivel 2 en consolidación (4 de 6 áreas
aplicables satisfechas)**. Con las tres acciones de prioridad alta del plan de
mejora —validación registrada, revisión de avance con acta y plan de calidad con
registro de no conformidades— el nivel 2 quedaría sustentado con evidencia
verificable. Alcanzar el nivel 3 pleno exigiría, además, un proceso
organizacional estándar con propietario y un ciclo de mejora planificado, algo que
en un equipo de tres personas sobre un solo producto es razonable dejar como
hoja de ruta y no como meta inmediata.

Se reitera el límite del ejercicio: **este informe es una autoevaluación
académica basada en evidencia del repositorio, no una appraisal SCAMPI, y no
otorga ningún nivel de madurez certificado.**

---

## 11. Referencias

### Modelo

1. CMMI Institute (ISACA). *What is CMMI?* https://cmmiinstitute.com/cmmi/intro
2. CMMI Institute (ISACA). *CMMI Development.* https://cmmiinstitute.com/cmmi/dev
3. CMMI Institute (ISACA). *CMMI Levels of Capability and Performance.* https://cmmiinstitute.com/learning/appraisals/levels
4. ISACA. *CMMI Model Quick Reference Guide.* https://www.isaca.org/resources/reference-guide/cmmi-model-quick-reference-guide
5. Software Engineering Institute. *CMMI for Development, Version 1.3* (CMU/SEI-2010-TR-033). https://resources.sei.cmu.edu/library/asset-view.cfm?assetid=9661
6. ISACA. *CMMI Updates Take Performance Improvements to the Next Level* (blog, 2023). https://www.isaca.org/resources/news-and-trends/isaca-now-blog/2023/cmmi-updates-take-performance-improvements-to-the-next-level

Todas las referencias del modelo se consultaron el 8 de diciembre de 2026 y
respondieron con estado HTTP 200.

### Documentos internos del proyecto

7. `Documentacion/pruebas/Actividad módulo 2_Plan de pruebas.docx` (v1.3, ISO/IEC IEEE 29119-3).
8. `Documentacion/pruebas/Actividad módulo 2_Tabla Control de cambios y versiones.docx` (0.1 a 2.13).
9. `Documentacion/pruebas/evidencias-no-funcionales/README.md` y artefactos `rnf03-*` y `rnf04-*`.
10. `Actividades/Villadent-cronograma.md`, `Actividades/Villadent-presupuesto.md` y `Actividades/Villadent.pod`.
11. `Desarrollo/docs/pipeline-ci-cd.md`, `Desarrollo/docs/despliegue-produccion.md` y demás documentos de `Desarrollo/docs/`.
12. `Desarrollo/backend/docs/development-prompt.md`.
13. `CLAUDE.md` y `README.md` de la raíz del repositorio.
14. `.github/workflows/ci.yml` y `.github/workflows/deploy.yml`.

---

## Anexo A — Evidencia verificable y comandos de consulta

Los conteos de este informe se obtuvieron sin ejecutar las suites, con los
siguientes comandos desde la raíz del repositorio:

| Dato | Consulta |
| --- | --- |
| Commits totales | `git log --oneline \| wc -l` |
| Proporción de Conventional Commits | `git log --format=%s \| grep -cE '^(feat\|fix\|docs\|test\|ci\|chore\|refactor\|style\|perf\|build)'` sobre el total |
| PR fusionadas | `gh pr list --state merged --limit 300 --json number \| jq length` |
| Issues | `gh issue list --state all --json number` |
| Pruebas de backend | `grep -r "@Test" Desarrollo/backend/src/test \| wc -l` |
| Pruebas de frontend | `grep -rE "^\s*(it\|test)\(" Desarrollo/frontend/src --include=*.spec.ts \| wc -l` |
| Casos E2E | `grep -r "test(" Desarrollo/frontend/e2e --include=*.spec.ts \| wc -l` |
| Migraciones | `ls Desarrollo/backend/src/main/resources/db/migration \| wc -l` |
| Filas del control de cambios | `grep -cE '^\s+[0-9]{2}/[0-9]{2}/2026'` sobre la extracción de la tabla |

**Limitaciones declaradas.** Las cifras de pruebas corresponden al número de casos
declarados en el código al corte, no a una ejecución de las suites durante esta
valoración. Las cifras de rendimiento y seguridad provienen de la evidencia
histórica del 26 de noviembre de 2026 en un entorno aislado, documentada como tal
en su propio README, y no constituyen un acuerdo de nivel de servicio. El estado
de ejecución de la matriz de trazabilidad y del informe de resultados es el que
declara la versión 1.3 del plan de pruebas.
