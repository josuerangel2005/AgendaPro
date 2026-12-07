# Especificación Técnica: Sistema de Roles y Permisos (RBAC Ligero inspirado en AWS IAM)

## 1. Objetivo
Desacoplar la identidad del usuario de sus funciones operativas dentro de cada clínica o negocio (*tenant*). Un mismo usuario (por ejemplo, una doctora que también es dueña de la clínica) debe poder tener múltiples roles simultáneos (`["ADMIN", "DOCTOR"]`) utilizando una sola cuenta, validando el acceso en backend y frontend mediante **permisos atómicos** en lugar de nombres de roles quemados en el código.

---

## 2. Catálogo de Permisos Atómicos (`recurso:accion`)
Definir una lista fija de permisos granulares en el sistema:

* **Agenda y Citas:**
  * `agenda:ver_propia` — Ver únicamente las citas asignadas a su propio perfil profesional.
  * `agenda:ver_todas` — Ver las agendas de todos los profesionales del negocio.
  * `citas:gestionar` — Crear, reprogramar, confirmar y cancelar citas de cualquier cliente/paciente.
* **Pacientes / Clientes:**
  * `pacientes:gestionar` — Crear y editar datos de pacientes o clientes.
* **Configuración y Catálogo:**
  * `servicios:gestionar` — Crear, editar y desactivar procedimientos/servicios, duraciones y precios.
  * `clinica:configurar` — Editar logo, colores primario/secundario y horarios de atención del *tenant*.
* **Personal y Seguridad:**
  * `personal:crear` — Registrar nuevos usuarios en el negocio.
  * `personal:desactivar` — Activar o desactivar cuentas de personal (*Soft Delete*, nunca borrado físico).
* **Analítica y Perfil:**
  * `reportes:ver` — Acceder a métricas de citas, asistencia e ingresos estimados.
  * `perfil:editar` — Editar sus propios datos básicos, foto y contraseña.

---

## 3. Roles Predefinidos (Agrupación de Permisos)
Cada rol agrupa un conjunto de permisos del catálogo anterior. Un usuario almacena un arreglo de roles (`roles: string[]`).

* **`DOCTOR` (Profesional que atiende):**
  * **Permisos:** `["agenda:ver_propia", "perfil:editar"]`
  * **Comportamiento:** Cualquier usuario activo que tenga este rol en su arreglo aparecerá habilitado en el catálogo público para que los clientes agenden citas con él.
* **`AUXILIAR` (Recepción / Asistente administrativa):**
  * **Permisos:** `["agenda:ver_todas", "citas:gestionar", "pacientes:gestionar", "servicios:gestionar", "clinica:configurar", "personal:crear", "perfil:editar"]`
* **`ADMIN` (Dueño / Administrador principal):**
  * **Permisos:** Todos los permisos de `AUXILIAR` + `["personal:desactivar", "reportes:ver"]` (o permiso comodín `"*"` evaluado en el middleware).

### Ejemplos de combinación en un solo usuario
* **Doctora dueña de clínica:** `roles: ["ADMIN", "DOCTOR"]` $\rightarrow$ Tiene acceso total administrativo y además tiene su propia agenda activa.
* **Secretaria / Recepcionista:** `roles: ["AUXILIAR"]` $\rightarrow$ Opera la clínica completa, pero no puede desactivar personal ni ver reportes financieros.
* **Odontólogo contratado:** `roles: ["DOCTOR"]` $\rightarrow$ Solo gestiona su perfil y consulta su agenda del día.
* **Dueño inversionista (no atiende):** `roles: ["ADMIN"]` $\rightarrow$ Gestiona el negocio y reportes, pero no aparece como opción en la agenda pública.

---

## 4. Flujo Técnico (Backend y Frontend)

### 4.1. Autenticación y Payload del JWT
Al iniciar sesión, el backend consulta los roles del usuario dentro del *tenant* actual, resuelve la unión de todos sus permisos sin duplicados y los incluye en el payload del JWT (o en el endpoint `/auth/me`):

```json
{
  "sub": "user_123",
  "tenantId": "villadent",
  "roles": ["ADMIN", "DOCTOR"],
  "permissions": [
    "agenda:ver_propia",
    "agenda:ver_todas",
    "citas:gestionar",
    "pacientes:gestionar",
    "servicios:gestionar",
    "clinica:configurar",
    "personal:crear",
    "personal:desactivar",
    "reportes:ver",
    "perfil:editar"
  ]
}
```

### 4.2. Protección de Endpoints (Backend)
* Implementar un *Guard* o *Middleware* de autorización que valide **permisos**, no nombres de roles.
* **Ejemplo:** `PATCH /api/personal/:id/desactivar` exige el permiso `personal:desactivar`.
* Validar siempre en cada petición que el `tenantId` del token coincida con el subdominio desde donde se realiza la solicitud.

### 4.3. Renderizado Condicional (Frontend)
* Crear un helper global `hasPermission(permission: string)` para mostrar u ocultar botones, vistas y rutas del menú lateral.
* Para listar los profesionales disponibles al agendar una cita, filtrar los usuarios activos del *tenant* cuyo arreglo `roles` contenga `"DOCTOR"`.

### 4.4. Experiencia de Usuario (UI al crear personal)
* No exponer la lista técnica de permisos al usuario final.
* En el formulario de **"Nuevo Personal"**, mostrar un selector simple de **Cargo** (`Administrador` o `Auxiliar` o `Solo Profesional`) y un interruptor (*switch*) adicional: **"¿Este usuario atiende pacientes / tiene agenda propia?"**. Si se activa, se añade `"DOCTOR"` al arreglo `roles`.

---

## 5. Escalabilidad Multisector (Odontología, Estética, Veterinaria)
* Mantener el nombre técnico interno del rol (`DOCTOR` o `PROFESIONAL`) intacto en base de datos y código.
* Usar un diccionario de etiquetas por *tenant* en el frontend para mostrar `"Doctor"`, `"Estilista"` o `"Veterinario"` según el rubro configurado del negocio, sin modificar la lógica de autorización.