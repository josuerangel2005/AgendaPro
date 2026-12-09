# Pruebas de despliegue

**Proyecto:** Villadent — Sistema Web de Agendamiento y Recordatorio de Citas
**Curso:** Ingeniería de Software II
**Integrantes:** Yenderson Josué Rangel Martínez (1127045112), Diego Andrés Becerra Bonilla (1127046551), Jesús David Leal Espinel (1094047490)
**Fecha:** 2026-12-08
**Versión:** 1.0

## 1. Objetivo

Verificar que el proceso de despliegue del sistema Villadent a la infraestructura de producción (una máquina virtual de AWS EC2 dentro de la capa gratuita, con Docker Compose, PostgreSQL 16 y Caddy) es reproducible, seguro y reversible. Este documento define los casos de prueba de despliegue `CP-DEP-nn`, registra los resultados de las comprobaciones que sí pueden ejecutarse en local sin tocar ningún servidor y deja explícitamente marcados como **«Pendiente de ejecución en el servidor»** los casos que requieren la máquina real o los servicios en la nube.

El documento complementa el plan de pruebas del curso (`Actividad módulo 2_Plan de pruebas.docx`): el plan cubre requisitos funcionales y no funcionales del producto (`CP-RFxx-nn`, `CP-RNFxx-nn`), mientras que este documento cubre el despliegue como proceso. Los casos de este documento se enlazan con los del plan cuando la comprobación de despliegue valida un requisito no funcional (por ejemplo, seguridad de cabeceras o CORS).

## 2. Sistema bajo prueba

La arquitectura de despliegue vigente es:

- **Frontend:** Angular publicado en Vercel, en el dominio del proyecto (`agendapro.co` y `*.agendapro.co`). El frontend reescribe `/api/*` hacia la API.
- **Backend:** Spring Boot empaquetado en una imagen ARM64 (`Dockerfile.prod`) y publicado en GitHub Container Registry (GHCR).
- **Base de datos:** PostgreSQL 16 en un contenedor, sin puerto publicado, en una red interna de Docker.
- **Proxy y TLS:** Caddy como terminación HTTPS y proxy inverso hacia `api:8080`.
- **Máquina:** AWS EC2 `t4g.small` (ARM64, 2 vCPU, 2 GiB de RAM, Ubuntu 24.04), región `us-east-2` (Ohio), en la **capa gratuita** de AWS.
- **Aprovisionamiento:** plantilla de CloudFormation `Desarrollo/deploy/aws/agendapro-free-tier.yaml`.
- **Configuración inicial:** `bootstrap-vm.sh` (Docker, swap, iptables, temporizadores de respaldo y auto-despliegue).
- **Entrega continua:** GitHub Actions (`ci.yml`, `deploy.yml`); la VM consulta GHCR cada 5 minutos y aplica la imagen nueva con `auto-deploy.sh` → `deploy.sh`.

El objetivo de costo es **USD 0** y solo se sostiene si la cuenta de AWS está confirmada en la capa gratuita y con créditos disponibles. Cualquier servicio fuera de la capa gratuita queda fuera del alcance de este despliegue.

## 3. Estrategia de prueba

Las pruebas de despliegue se organizan en tres capas, de menor a mayor costo:

1. **Capa local (ejecutada en este documento).** Validación de sintaxis de scripts, pruebas unitarias de los scripts de despliegue con dobles (`docker`, `curl`, `doppler` simulados), validación de la configuración de Docker Compose y validación estructural de los archivos YAML. No requiere red, credenciales ni servidor.
2. **Capa de integración en CI.** Ejecución de los flujos de GitHub Actions (`backend`, `frontend`, `e2e`) y construcción/publicación de la imagen ARM64. Requiere GitHub y no se ejecuta en local; se marca como pendiente de ejecución en CI.
3. **Capa de servidor (smoke test y operación real).** Aprovisionamiento de la VM, primer despliegue, smoke test contra el ambiente desplegado, rollback, respaldo y restauración, TLS y rotación de secretos. Requiere la cuenta de AWS, el servidor y los servicios externos (Vercel, GHCR, Doppler, Meta); se marca como **«Pendiente de ejecución en el servidor»**.

Las pruebas de carga, estrés, volumen y soak **no** se ejecutan contra producción; su lugar es un ambiente aislado y se documentan en la propuesta de pruebas en la nube. Esta separación sigue las secciones 4.2 y 8 del plan de pruebas.

## 4. Ambiente de ejecución local

| Elemento | Valor observado |
|---|---|
| Sistema | Linux (worktree del repositorio) |
| Fecha de ejecución | 2026-12-09 (UTC) |
| `pandoc` | 3.11 |
| `docker` / `docker compose` | Disponible |
| `python3` + PyYAML | 6.0.4 |
| `shellcheck` | No instalado |
| `actionlint` | No instalado |
| `cfn-lint` | No instalado |
| Variables y credenciales reales | No se usaron |

Las comprobaciones locales se ejecutaron con datos ficticios y valores de ejemplo. Nunca se conectó a AWS, GitHub, Vercel, Doppler, Meta ni a ningún host remoto para desplegar, y no se usaron credenciales.

## 5. Casos de prueba

### 5.1 Casos ejecutables en local

| ID | Título y objetivo | Precondición | Pasos | Resultado esperado | Nivel | Resultado |
|---|---|---|---|---|---|---|
| CP-DEP-01 | Verificar la sintaxis de todos los scripts de despliegue | Repositorio con los scripts | Ejecutar `bash -n <script>` sobre los 13 scripts de `Desarrollo/deploy/` y `Desarrollo/deploy/tests/` | Los 13 scripts pasan la verificación sin errores | U | **Ejecutado — PASS** (13/13). Evidencia: `dep-bash-syntax.txt` |
| CP-DEP-02 | Verificar la lógica de `deploy.sh` (despliegue y rollback) con dobles | Docker y `curl` simulados | `bash Desarrollo/deploy/tests/deploy-test.sh` | Pasan los 9 escenarios: `pull`, `wrong-image`, `up`, `dump`, `happy`, `first`, `rollback`, `local-missing`, `local-present` | U | **Ejecutado — PASS** (9/9, exit 0). Evidencia: `dep-test-deploy-test.txt` |
| CP-DEP-03 | Verificar la lógica de `auto-deploy.sh` con dobles | Docker, `deploy.sh` y `smoke-test.sh` simulados | `bash Desarrollo/deploy/tests/auto-deploy-test.sh` | Pasan los 10 escenarios, incluidos `locked`, `missing-revision`, `deploy-fails`, `smoke-fails` y `rollback-fails` | U | **Ejecutado — PASS** (10/10, exit 0). Evidencia: `dep-test-auto-deploy-test.txt` |
| CP-DEP-04 | Verificar la lógica de `sync-secrets.sh` con Doppler simulado | Doppler simulado | `bash Desarrollo/deploy/tests/sync-secrets-test.sh` | Pasan los 5 escenarios y se conserva `api.env` con modo 600 y sin archivos sobrantes | U | **Ejecutado — PASS** (5/5, exit 0). Evidencia: `dep-test-sync-secrets-test.txt` |
| CP-DEP-05 | Validar la configuración de `docker-compose.prod.yml` | Archivos de ejemplo copiados a un directorio temporal | `docker compose --env-file .env -f docker-compose.prod.yml config` con y sin valores rellenados | Con los ejemplos sin rellenar falla indicando las variables obligatorias; con valores ficticios válidos renderiza `api`, `caddy` y `db` sin errores | I | **Ejecutado — PASS**. Sin rellenar: falla como se espera (`dep-compose-config.txt`). Relleno: exit 0 (`dep-compose-config-filled.txt`) |
| CP-DEP-06 | Validar estructuralmente la plantilla de CloudFormation | PyYAML disponible | Cargar `agendapro-free-tier.yaml` con un constructor para etiquetas intrínsecas (`!Or`) | El documento se parsea y expone `Parameters`, `Resources` y `Outputs` coherentes | I | **Ejecutado — PASS** (parse estructural). Evidencia: `dep-yaml-validation.txt` |
| CP-DEP-07 | Validar los archivos YAML de los flujos de CI/CD | PyYAML disponible | Cargar `ci.yml` y `deploy.yml` con `SafeLoader` | Ambos se parsean como documentos válidos | I | **Ejecutado — PASS**. Evidencia: `dep-yaml-validation.txt` |
| CP-DEP-21 | Respaldo cifrado fuera del servidor y restauración | Docker y `gpg` disponibles; servidor S3 compatible local (`adobe/s3mock`); no se usan credenciales reales | `bash Desarrollo/deploy/tests/backup-test.sh` y `bash Desarrollo/deploy/tests/backup-roundtrip-test.sh` | Con dobles: `BACKUP_S3_BUCKET` sin definir conserva el comportamiento anterior; definido, cifra con GPG, sube la clave correcta y verifica el tamaño; si falla la subida, el respaldo local se conserva y el script sale con código distinto de cero. Round-trip real: se siembran 5 tablas, `backup-db.sh` produce el `.dump.gpg`, se sube y descarga, `restore-db.sh` restaura en una base nueva y los conteos coinciden | I | **Ejecutado — PASS** en local: 6/6 escenarios con dobles (`dep-test-backup-test.txt`) y round-trip con 5 tablas (`dep-backup-roundtrip.txt`). Ejecución en el servidor: **Pendiente de ejecución en el servidor** |

**Nota sobre CP-DEP-05.** El primer intento con los archivos de ejemplo tal como están en el repositorio falla porque `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `PLATFORM_DB_PASSWORD`, `API_TAG` y `API_DOMAIN` están vacíos a propósito en los ejemplos y en producción los llena `bootstrap-vm.sh` desde `db.env` y `.env`. Ese fallo es el comportamiento esperado de una configuración incompleta, no un defecto del archivo de Compose. Al rellenarlos con valores ficticios, la configuración renderiza correctamente los tres servicios, con los límites de memoria previstos: `api` 1 GiB, `db` 512 MiB y `caddy` 128 MiB.

**Nota sobre CP-DEP-06 y CP-DEP-07.** La validación es solo estructural: no se ejecutó `cfn-lint` ni `actionlint` porque no están instalados. Por lo tanto, estos casos no sustituyen la validación real en CI ni el despliegue de la pila.

**Nota sobre CP-DEP-21.** El round-trip se ejecutó en local con PostgreSQL 16 y un servidor S3 compatible (`adobe/s3mock:5.2.3`) porque las imágenes de MinIO ya no están disponibles en Docker Hub. El cliente de AWS usado es la imagen fijada `amazon/aws-cli:2.37.9`, la misma que ejecuta el servidor. La prueba no tocó AWS ni usó credenciales reales: las claves de AWS son ficticias y el bucket es local. La ejecución en el servidor con el bucket real queda pendiente.

### 5.2 Casos que requieren el servidor o servicios en la nube

| ID | Título y objetivo | Precondición | Pasos | Resultado esperado | Nivel | Resultado |
|---|---|---|---|---|---|---|
| CP-DEP-08 | Aprovisionar la VM con `bootstrap-vm.sh` de forma idempotente | Cuenta de AWS en capa gratuita confirmada; pila de CloudFormation creada; acceso SSH desde `/32` | Ejecutar `bootstrap-vm.sh` como root y repetirlo | Docker, swap, iptables 22/80/443, `/opt/agendapro` y los temporizadores `agendapro-backup` y `agendapro-auto-deploy` quedan instalados; la segunda ejecución no rompe nada | E2E | Pendiente de ejecución en el servidor |
| CP-DEP-09 | Primer despliegue manual con `deploy.sh` | VM preparada; imagen ARM64 en GHCR; `db.env` y `.env` llenos | `./deploy.sh sha-xxxxxxx` | La API queda sana en `http://127.0.0.1:8080/actuator/health`, la imagen en ejecución coincide con el tag y la base de datos responde | E2E | Pendiente de ejecución en el servidor |
| CP-DEP-10 | Revocar privilegios de escritura de `agendapro_app` sobre el historial de Flyway y los roles | Despliegue previo con tablas `flyway_schema_history` y `roles` | Inspeccionar los privilegios efectivos de `agendapro_app` tras `deploy.sh` | `agendapro_app` no puede `INSERT`, `UPDATE` ni `DELETE` sobre esas tablas | I | Pendiente de ejecución en el servidor (la lógica queda cubierta por CP-DEP-02) |
| CP-DEP-11 | Auto-despliegue por temporizador | CI en `main` en verde; imagen nueva publicada en GHCR; temporizador activo | Esperar hasta 5 minutos y revisar `journalctl -u agendapro-auto-deploy` | La VM detecta el tag nuevo, despliega y deja `state/current_tag` actualizado | E2E | Pendiente de ejecución en el servidor |
| CP-DEP-12 | Smoke test contra el ambiente desplegado | API y frontend publicados; URLs configuradas | `./smoke-test.sh --profile deployed --api https://api.agendapro.co --web https://agendapro.co` | Pasan la resolución de clínica, el 404 de clínica desconocida, el 401 sin sesión, el 403 del webhook con token incorrecto y el 403 de CORS | E2E | Pendiente de ejecución en el servidor |
| CP-DEP-13 | Cabeceras de seguridad del frontend y redirección HTTPS | Frontend desplegado con HTTPS | Revisar CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` y la redirección 3xx | Las cabeceras están presentes y el tráfico HTTP redirige a HTTPS | E2E | Pendiente de ejecución en el servidor |
| CP-DEP-14 | Rollback automático cuando falla el smoke test | Despliegue nuevo defectuoso | Provocar un fallo de smoke test con `SMOKE_API_URL` y `SMOKE_FRONT_URL` configurados | `auto-deploy.sh` ejecuta `deploy.sh --rollback`, deja `state/failed_tag` y conserva la versión anterior | E2E | Pendiente de ejecución en el servidor (la lógica queda cubierta por CP-DEP-03) |
| CP-DEP-15 | Respaldo diario, copia cifrada en S3 y restauración en base aislada | Temporizador `agendapro-backup` activo; `BACKUP_S3_BUCKET` configurado y clave pública GPG en `/opt/agendapro/backup-public.asc` | Revisar `/opt/agendapro/backups/db-*.dump`, los objetos `backups/AAAA/MM/*.dump.gpg` en S3 y restaurar uno en una base aislada | Se genera un respaldo diario con modo 600, se conservan 7 días en la VM y 30 días cifrados en S3, y la restauración en una base aislada es correcta | E2E | Pendiente de ejecución en el servidor |
| CP-DEP-16 | Rotación de secretos desde Doppler | Token de Doppler en `state/doppler-token` | Ejecutar `sync-secrets.sh` con y sin token | Con token actualiza `api.env` y conserva un respaldo `api.env.bak-*`; sin token no bloquea el despliegue | I | Pendiente de ejecución en el servidor (la lógica queda cubierta por CP-DEP-04) |
| CP-DEP-17 | Certificado TLS automático de Caddy | DNS `api.agendapro.co` apuntando a la IP pública | Acceder a `https://api.agendapro.co/actuator/health` | Caddy obtiene y renueva el certificado; la respuesta es 200 sobre HTTPS | E2E | Pendiente de ejecución en el servidor |
| CP-DEP-18 | Flujo de CI (backend, frontend y E2E) | Repositorio con GitHub Actions habilitado | Abrir un PR y revisar los trabajos `Backend`, `Frontend` y `End-to-end` | Los tres trabajos terminan en verde y publican sus artefactos | E2E | Pendiente de ejecución en CI (requiere GitHub; no se ejecuta en local) |
| CP-DEP-19 | Construcción y publicación de la imagen ARM64 | Secrets de despliegue configurados | Revisar el flujo `Deploy API` tras un `main` en verde | La imagen `linux/arm64` se publica en GHCR con el tag `sha-xxxxxxx` y `latest` | E2E | Pendiente de ejecución en CI (requiere GitHub/GHCR) |
| CP-DEP-20 | Despliegue del frontend en Vercel | Secrets de Vercel configurados | Revisar el trabajo `Deploy the frontend to Vercel` | El frontend se publica en producción y responde 200 | E2E | Pendiente de ejecución en CI (requiere Vercel) |

## 6. Resumen de resultados

| Resultado | Casos | Observación |
|---|---|---|
| Ejecutado en local — PASS | CP-DEP-01, CP-DEP-02, CP-DEP-03, CP-DEP-04, CP-DEP-05, CP-DEP-06, CP-DEP-07, CP-DEP-21 | 8 casos con evidencia en `evidencias-despliegue/` |
| Pendiente de ejecución en CI | CP-DEP-18, CP-DEP-19, CP-DEP-20 | Requieren GitHub Actions, GHCR y Vercel |
| Pendiente de ejecución en el servidor | CP-DEP-08, CP-DEP-09, CP-DEP-10, CP-DEP-11, CP-DEP-12, CP-DEP-13, CP-DEP-14, CP-DEP-15, CP-DEP-16, CP-DEP-17 | Requieren la VM de AWS y los servicios externos |

Ningún resultado de este documento se inventó: los casos marcados como pendientes no tienen evidencia porque la ejecución real todavía no se autorizó.

## 7. Evidencia adjunta

Todos los archivos están en `Documentacion/pruebas/evidencias-despliegue/`:

| Archivo | Contenido | Comando registrado | Resultado |
|---|---|---|---|
| `dep-bash-syntax.txt` | Verificación de sintaxis de los 13 scripts | `bash -n <script>` | 13/13 OK |
| `dep-test-deploy-test.txt` | Pruebas de `deploy.sh` con dobles | `bash Desarrollo/deploy/tests/deploy-test.sh` | 9/9 PASS, exit 0 |
| `dep-test-auto-deploy-test.txt` | Pruebas de `auto-deploy.sh` con dobles | `bash Desarrollo/deploy/tests/auto-deploy-test.sh` | 10/10 PASS, exit 0 |
| `dep-test-sync-secrets-test.txt` | Pruebas de `sync-secrets.sh` con Doppler simulado | `bash Desarrollo/deploy/tests/sync-secrets-test.sh` | 5/5 PASS, exit 0 |
| `dep-test-backup-test.txt` | Pruebas de `backup-db.sh` con `docker` y `gpg` simulados | `bash Desarrollo/deploy/tests/backup-test.sh` | 6/6 PASS, exit 0 |
| `dep-backup-roundtrip.txt` | Round-trip real: respaldo, cifrado, subida, descarga y restauración en PostgreSQL local con S3 simulado | `bash Desarrollo/deploy/tests/backup-roundtrip-test.sh` | PASS, 5 tablas con conteos iguales, exit 0 |
| `dep-compose-config.txt` | Configuración de Compose con los ejemplos sin rellenar | `docker compose ... config` | Falla por variables obligatorias vacías (esperado) |
| `dep-compose-config-filled.txt` | Configuración de Compose con valores ficticios | `docker compose ... config` | exit 0; servicios `api`, `caddy`, `db` |
| `dep-yaml-validation.txt` | Parseo de la plantilla de CloudFormation y de los workflows | PyYAML | Estructura válida |

## 8. Limitaciones

- Los workflows de GitHub Actions no pueden ejecutarse en local; solo se validó su estructura YAML. La ejecución real de CI/CD queda pendiente en GitHub.
- No se ejecutó `shellcheck` ni `actionlint` porque no están instalados en el ambiente local. Se recomienda añadirlos a CI como comprobación estática.
- La plantilla de CloudFormation se validó solo a nivel estructural; no se ejecutó `cfn-lint` ni un despliegue real de la pila.
- El smoke test `--profile deployed` requiere la API y el frontend publicados; no se ejecutó contra ningún host remoto.
- El objetivo de costo USD 0 depende de que la cuenta de AWS esté en la capa gratuita y con créditos. Antes de crear la pila hay que verificarlo en Billing; si la cuenta es de pago o no se puede verificar, no se despliega.
- La prueba de round-trip de respaldos (CP-DEP-21) usó `adobe/s3mock:5.2.3` como servidor S3 local porque las imágenes de MinIO ya no están publicadas; el protocolo y el cliente (`amazon/aws-cli:2.37.9`) son los mismos que en producción.
- Los servicios de Meta (WhatsApp) y el envío real de recordatorios no forman parte de estos casos; se cubren en el plan de pruebas y en la prueba con usuarios reales.

## 9. Trazabilidad con el plan de pruebas

El smoke test de despliegue (`smoke-test.sh`) valida, además del proceso, varios requisitos del plan:

| Caso del plan | Qué valida el smoke test |
|---|---|
| CP-RF14-01 | Resolución de la clínica por `X-Clinic-Slug` con HTTP 200 y datos de la clínica |
| CP-RF14-02 | Clínica desconocida responde 404 `clinic_not_found` |
| CP-RF14-21 | El host de plataforma no resuelve una clínica |
| CP-RF09-04 | Endpoint protegido sin sesión responde 401 |
| CP-RF02-11 | Webhook de WhatsApp con token incorrecto responde 403 |
| CP-RNF03-03 | CORS rechaza un origen desconocido con 403, cabeceras de seguridad presentes y redirección HTTPS |

Estos casos del plan se ejecutan en el servidor dentro de CP-DEP-12 y CP-DEP-13. En local solo se validó la lógica de los scripts que los ejecutan.

## 10. Plantilla de registro de resultados en el servidor

Cuando se autorice la ejecución en el servidor, cada caso pendiente se registra así:

| Fecha | Ambiente | Commit / tag | Caso | Resultado | Evidencia |
|---|---|---|---|---|---|
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-08 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-09 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-10 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-11 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-12 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-13 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-14 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-15 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-16 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-17 | | |
| | Producción AWS | `sha-xxxxxxx` | CP-DEP-21 | | |
| | GitHub Actions | `sha-xxxxxxx` | CP-DEP-18 | | |
| | GitHub Actions | `sha-xxxxxxx` | CP-DEP-19 | | |
| | GitHub Actions / Vercel | `sha-xxxxxxx` | CP-DEP-20 | | |
