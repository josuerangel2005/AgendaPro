# Investigación y propuesta para pruebas de aplicación o plataformas en la nube

**Proyecto:** Villadent — Sistema Web de Agendamiento y Recordatorio de Citas
**Curso:** Ingeniería de Software II
**Integrantes:** Yenderson Josué Rangel Martínez (1127045112), Diego Andrés Becerra Bonilla (1127046551), Jesús David Leal Espinel (1094047490)
**Fecha:** 2026-12-08
**Versión:** 2.0

> Este documento responde a la evidencia «investigación y propuesta para pruebas de aplicación o plataformas en la nube» del curso. Propone qué probar en la nube, con qué herramientas, en qué orden y reutilizando lo que ya existe en el repositorio. Complementa el plan de pruebas; no lo reemplaza ni modifica la matriz ni el reporte de resultados.

## 1. Conclusión

El sistema se puede probar en la nube dentro de la capa gratuita de AWS con tres capas:

1. **Smoke test no destructivo** después de cada despliegue (`Desarrollo/deploy/smoke-test.sh`), contra la API y el frontend publicados.
2. **Pruebas funcionales E2E** con Playwright contra un ambiente aislado, nunca contra producción con datos reales.
3. **Pruebas de carga con k6** para los requisitos de rendimiento `CP-RNF04-*`, también contra un ambiente aislado.

Las herramientas gratuitas cubren los objetivos del curso. Los servicios pagos (Azure Load Testing, navegadores en la nube, Playwright Workspaces) son opcionales y quedan fuera del alcance mientras no haya crédito de estudiante y autorización explícita. **Restricción vigente del equipo, textual: «todo deb ser en la capa gratuita de AWS».**

La plataforma de despliegue es AWS EC2 `t4g.small` (ARM64) con Docker Compose, PostgreSQL 16 y Caddy, condicionada a confirmar que la cuenta está en la capa gratuita; eso se detalla en la sección 3.

## 2. Qué significa probar en la nube

| Tipo de prueba | Qué valida | Dónde aplica en este proyecto |
|---|---|---|
| Despliegue y smoke | Que el artefacto desplegado arranca, responde y respeta cabeceras y CORS | `smoke-test.sh` contra API y frontend publicados |
| Funcional E2E | Flujos completos de usuario en un navegador real | Playwright sobre un ambiente aislado |
| Carga, estrés y picos | Tiempo de respuesta y estabilidad bajo concurrencia | k6 sobre el ambiente aislado; casos `CP-RNF04-02`, `CP-RNF04-03`, `CP-RNF04-04` |
| Volumen | Rendimiento con muchos datos históricos | k6 con datos ficticios; `CP-RNF04-05` |
| Soak | Estabilidad en una ventana larga | k6 de 2 horas; `CP-RNF04-06` |
| DAST | Vulnerabilidades web en ejecución | OWASP ZAP baseline |
| SAST y dependencias | Vulnerabilidades en código y librerías | Semgrep, Dependency-Check, `pnpm audit` |
| Compatibilidad | Navegadores y resoluciones | Playwright multi-navegador; `CP-RNF01-02` |
| Resiliencia | Caídas de dependencias y recuperación | Pruebas controladas contra el ambiente aislado |
| Observabilidad y costo | Salud y gasto del ambiente | Métricas básicas de EC2, logs de Docker/Caddy y presupuesto de AWS |

Regla de oro: **las pruebas que crean citas, inician sesión o escriben datos no se ejecutan contra producción**. El smoke test puede correr contra producción porque solo lee y comprueba rechazos; las pruebas de carga, volumen, soak y E2E que crean datos van contra un ambiente aislado que se destruye al terminar.

## 3. Restricción de costo: solo capa gratuita de AWS

### 3.1 Cambio de la capa gratuita de AWS

AWS cambió su modelo de capa gratuita: **desde el 15 de julio de 2025, las cuentas nuevas reciben un plan gratuito basado en créditos**, no el esquema anterior de 12 meses por servicio. Por eso el equipo **debe verificar el tipo de cuenta y el saldo de créditos antes de crear cualquier recurso**. Si la cuenta es de pago, está fuera del plan gratuito o no se puede verificar, **no se despliega**.

Fuentes: <https://aws.amazon.com/free/> y <https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-with-aws-and-earn-credits/>.

### 3.2 Verificación previa obligatoria

1. Entrar a **Billing and Cost Management → Free Tier / Credits** y confirmar el plan y los créditos.
2. Crear un **presupuesto de gasto cero** (Zero spend budget) y activar alertas de capa gratuita. Las alertas **no bloquean** el gasto ni garantizan costo cero; solo avisan.
3. Confirmar la región `us-east-2` y el tipo de instancia `t4g.small`.
4. No unir la cuenta a AWS Organizations: la documentación advierte que eso puede convertir el plan a pago.

### 3.3 Servicios que podrían costar dinero (banderas)

| Servicio o consumo | Riesgo de costo | Mitigación |
|---|---|---|
| IPv4 pública de EC2 | Se cobra por hora según tarifa (~USD 0.005/h de lista) | Una sola IP, una sola instancia; revisar tarifa vigente |
| Almacenamiento EBS | Se cobra por GiB-mes fuera del paquete gratuito | Un solo volumen gp3 de 20 GiB |
| Transferencia de datos de salida | Se cobra por GB fuera del paquete | Bajo tráfico de pruebas; no descargar artefactos grandes |
| Créditos de CPU de `t4g` | Al agotarse, la instancia se limita; el modo Unlimited cobra extra | Usar el modo estándar, no Unlimited |
| NAT Gateway, Load Balancer, RDS, VPC endpoints | Se cobran aparte | No usarlos; la arquitectura es una sola VM sin esos servicios |
| Monitoreo detallado de CloudWatch | Se cobra por métrica | Métricas básicas solamente |
| Snapshots y volúmenes adicionales | Se cobran | No crear snapshots ni volúmenes extra |
| Azure Load Testing | Consumo por VUh; mínimo de 10 VUs y 10 minutos facturados | Solo si hay crédito de estudiante y autorización |
| Grafana Cloud k6 | 500 VUh/mes gratis; después se cobra | Mantener las pruebas dentro del límite |
| Playwright Workspaces | 30 días / 100 minutos de navegador y luego por minuto | No usarlo; Playwright local es gratuito |
| BrowserStack / LambdaTest | Gratis solo durante el primer año con Student Pack | Verificar vigencia antes de usarlo |
| Microsoft Playwright Testing | Retirado el 2026-03-08 | No planearlo |

## 4. Plataforma de despliegue elegida

| Opción | Estado | Motivo |
|---|---|---|
| **AWS EC2 `t4g.small` (capa gratuita)** | **Elegida, condicionada** | ARM64, 2 GiB, Docker Compose + PostgreSQL + Caddy; costo objetivo USD 0 si la cuenta está en el plan gratuito |
| Oracle Cloud Always Free (Ampere A1) | Descartada | Sin capacidad A1 disponible en la región |
| Azure for Students | Descartada | La suscripción no se pudo activar |
| Heroku Student Pack + Neon | Descartada | El plan de PostgreSQL no ofrece roles adicionales para RLS |
| Render (plan gratuito) | Descartada | Se suspende a los 15 minutos y rompe el recordatorio de RF05 |
| Google Compute Engine `e2-micro` | Descartada | RAM compartida de 1 GB insuficiente |
| Raspberry Pi + Tailscale | Descartada | Depende de la red doméstica y no es un ambiente de nube |

Detalle de la arquitectura en `Desarrollo/docs/despliegue-produccion.md`.

## 5. Comparativa de herramientas

| Herramienta | Qué hace | Costo y plan gratuito | Encaje |
|---|---|---|---|
| **k6 (OSS)** | Pruebas de carga y estrés con scripts JavaScript | Gratuito, licencia AGPL-3.0 | Scripts en `Desarrollo/perf`; cubre `CP-RNF04-*` |
| Grafana Cloud k6 | k6 administrado con reportes | 500 VUh/mes sin tarjeta; Pro desde USD 19/mes | Opcional; útil si se necesita historial |
| Azure Load Testing | Carga administrada en Azure | Consumo por VUh; sin cargo mensual de recurso desde marzo de 2025; mínimo 10 VUs y 10 minutos facturados si dura menos | Opcional; depende de crédito de estudiante |
| **Playwright (OSS)** | E2E en Chromium, Firefox y WebKit | Gratuito | Suite E2E en `Desarrollo/e2e`; cubre `CP-RNF01-02` |
| Playwright Workspaces | Navegadores administrados | 30 días / 100 minutos y luego por minuto | No necesario; Playwright local basta |
| **OWASP ZAP** | DAST pasivo y activo | Gratuito | `Desarrollo/security/zap`; complementa `CP-RNF03-03` |
| **Semgrep / Dependency-Check / `pnpm audit`** | SAST y dependencias | Gratuitos | `Desarrollo/security/sast` |
| BrowserStack | Navegadores y dispositivos reales | Gratis 1 año (Automate Mobile) con Student Pack | Opcional; verificar vigencia |
| LambdaTest / TestMu AI | Navegadores en la nube | Gratis 1 año (Live) con Student Pack | Opcional; verificar vigencia |
| **GitHub Actions** | CI y artefactos | Gratis en repositorios públicos y con runners autoalojados | Ya se usa en `ci.yml` y `deploy.yml` |
| Métricas de EC2 + logs de Docker/Caddy | Observabilidad básica | Incluida en la capa gratuita | Suficiente para el curso; sin monitoreo pago |

Fuentes principales: <https://github.com/grafana/k6>, <https://grafana.com/pricing/>, <https://azure.microsoft.com/pricing/details/load-testing/>, <https://playwright.dev/>, <https://learn.microsoft.com/azure/playwright-testing/>, <https://www.zaproxy.org/>, <https://semgrep.dev/>, <https://education.github.com/pack>, <https://docs.github.com/billing/managing-billing-for-github-actions>.

## 6. Entorno de pruebas en la nube

- **Nunca producción para pruebas que escriben.** Se usa un ambiente aislado: PostgreSQL temporal, imagen de la API con perfil `e2e` y un frontend de vista previa en Vercel.
- **Pila temporal de AWS** solo si la cuenta está confirmada en la capa gratuita y con créditos; si no, las pruebas E2E y de carga se ejecutan en local con Docker Compose.
- **Datos ficticios y teléfonos del equipo.** Nunca datos reales de pacientes.
- **Perfiles `demo` y `e2e`** solo en el ambiente aislado y restringidos; **jamás en producción** (ver `Desarrollo/e2e/README.md`).
- **El smoke test sí puede correr contra producción** porque es de solo lectura y comprueba rechazos.
- **Destruir la instancia temporal** al terminar para no consumir créditos.
- La clínica viaja en `X-Clinic-Slug`; el paciente no inicia sesión y gestiona su cita por el enlace personal enviado por WhatsApp (decisión de cambio de control 1.3).

## 7. Cómo ejecutar cada prueba

### 7.1 Smoke test de despliegue

```bash
Desarrollo/deploy/smoke-test.sh \
  --profile deployed \
  --api https://api.agendapro.co \
  --web https://agendapro.co \
  --report evidencias/smoke-report.txt
```

Comprueba: API viva, clínica conocida (`CP-RF14-01`), clínica desconocida 404 (`CP-RF14-02`), host de plataforma sin clínica (`CP-RF14-21`), endpoint protegido sin sesión 401 (`CP-RF09-04`), webhook con token incorrecto 403 (`CP-RF02-11`), CORS con origen desconocido 403 y cabeceras de seguridad (`CP-RNF03-03`), y redirección HTTPS. En local, el perfil `local` omite las comprobaciones que dependen del servidor.

### 7.2 E2E con Playwright

```bash
E2E_BASE_URL=https://staging.agendapro.co \
  pnpm exec playwright test --project=chromium-desktop
```

Los escenarios que crean citas corren solo en el ambiente aislado. `CP-RNF01-02` se ejecuta en los cuatro proyectos de navegador (escritorio y móvil).

### 7.3 Carga con k6

Los scripts de `Desarrollo/perf` apuntan por defecto a `http://127.0.0.1:8092/api/v1` y al frontend en `http://127.0.0.1:4292`. Contra un ambiente aislado se usa un túnel SSH o se parametriza la URL base (pendiente de parametrizar). Criterios medibles:

| Caso | Criterio |
|---|---|
| CP-RNF04-02 | 20 usuarios concurrentes durante 10 minutos, p95 < 2 s y cero fallos |
| CP-RNF04-03 | Rampa de 20 a 200 usuarios en 5 minutos; identificar el punto donde p95 supera 2 s, sin citas duplicadas ni perdidas, y volver a < 2 s un minuto después |
| CP-RNF04-04 | De 1 a 45 usuarios en 10 segundos abriendo el enlace de gestión y confirmando, como el pico de las 18:00; cero fallos y p95 < 2 s |
| CP-RNF04-05 | 4000 citas ficticias en un año y 15 citas por día; agenda diaria y reporte anual < 2 s |
| CP-RNF04-06 | 5 usuarios concurrentes durante 2 horas; p95 de los últimos 10 minutos ≤ p95 inicial + 20 %, sin errores y sin crecimiento sostenido de memoria |

### 7.4 Seguridad

```bash
Desarrollo/security/sast/run.sh
Desarrollo/security/zap/run.sh
```

ZAP en modo baseline es pasivo y **no cierra por sí solo** `CP-RNF03-03`; complementa el smoke test de cabeceras y CORS y la revisión de endpoints de actuator. El análisis SAST puede tardar hasta 60 minutos si actualiza la base de datos de NVD; conviene `NVD_API_KEY`.

## 8. Propuesta para este proyecto

1. **Fase 1 — Ambiente y smoke.** Confirmar la cuenta de AWS, crear la pila, preparar el ambiente aislado y dejar el smoke test en verde.
2. **Fase 2 — E2E y compatibilidad.** Ejecutar la suite Playwright y `CP-RNF01-02` en escritorio y móvil.
3. **Fase 3 — Carga.** Ejecutar `CP-RNF04-02` y `CP-RNF04-03`.
4. **Fase 4 — Picos, volumen y soak.** Ejecutar `CP-RNF04-04`, `CP-RNF04-05` y `CP-RNF04-06`.
5. **Fase 5 — Seguridad y cierre.** Ejecutar SAST y ZAP baseline, restaurar el ambiente y documentar los hallazgos en el proceso de defectos.

| Semana | Actividad |
|---|---|
| 1 | Verificar capa gratuita, crear ambiente aislado y smoke |
| 2 | E2E y compatibilidad de navegadores |
| 3 | Carga `CP-RNF04-02` y `CP-RNF04-03` |
| 4 | Picos `CP-RNF04-04`, volumen `CP-RNF04-05` y soak `CP-RNF04-06` |
| 5 | SAST, ZAP, restauración y cierre de evidencias |

Ninguna de estas pruebas sustituye la ejecución en el servidor; todas requieren autorización previa y, cuando aplique, créditos disponibles.

## 9. Plantilla de evidencia

| Fecha | Ambiente | Commit | Prueba | Resultado | Evidencia |
|---|---|---|---|---|---|
| | | | | | |

Los resultados deben incluir el comando exacto, la fecha, el ambiente y el archivo o enlace de la evidencia. No se registran resultados que no se hayan ejecutado.

## 10. Puntos por verificar

- Confirmar el plan y los créditos de AWS en Billing antes de crear la pila; un plan de pago o no verificable impide desplegar.
- Confirmar que la cuenta no está unida a AWS Organizations.
- Verificar la tarifa vigente de IPv4 pública y de EBS.
- Verificar la vigencia de BrowserStack y LambdaTest en <https://education.github.com/pack>.
- Revisar el precio de Vercel Pro; los créditos no garantizan costo cero.
- Reconfirmar la fecha de retiro de Microsoft Playwright Testing.
- Parametrizar la URL base de los scripts k6 antes de usarlos contra un ambiente remoto.
- Confirmar que los montos de Azure no se copiaron a la propuesta y que cualquier uso depende de crédito de estudiante.

## 11. Fuentes

- AWS Free Tier: <https://aws.amazon.com/free/>
- Cambio de la capa gratuita (15 de julio de 2025): <https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-with-aws-and-earn-credits/>
- Precio de IPv4 pública: <https://aws.amazon.com/vpc/pricing/>
- k6: <https://github.com/grafana/k6> y <https://grafana.com/pricing/>
- Azure Load Testing: <https://azure.microsoft.com/pricing/details/load-testing/>
- Playwright: <https://playwright.dev/>
- Microsoft Playwright Testing: <https://learn.microsoft.com/azure/playwright-testing/>
- OWASP ZAP: <https://www.zaproxy.org/>
- Semgrep: <https://semgrep.dev/>
- GitHub Student Pack: <https://education.github.com/pack>
- GitHub Actions: <https://docs.github.com/billing/managing-billing-for-github-actions>
