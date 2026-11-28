# Panel del psicólogo (frontend, Fase 1)

Contrato de API: [specs/psychologists.spec.md](../../../../../specs/psychologists.spec.md). Sin cambios de API, cookie, DTO ni error. Reglas visuales: [DESIGN.md](../../../../DESIGN.md) y [componentes](../../../shared/components/specs/components.spec.md).

## Alcance

- Ruta `/psychologist`: panel con la ficha profesional del psicólogo en sesión.
- Guard por rol: solo `Psychologist` entra a `/psychologist`.
- Tras login, un psicólogo aterriza en `/psychologist`.
- Sidebar según rol, dentro del `MainLayout` existente (no se crea otro layout).
- Fuera de alcance: agenda, alumnos, instrumentos, expediente (Fases 2 a 5). No hay pantallas ficticias ni placeholders de esas fases.

## Archivos

| Archivo | Estado | Función |
| --- | --- | --- |
| `modules/psychologist-dashboard/specs/psychologist-dashboard.spec.md` | nuevo | Esta spec. |
| `modules/psychologist-dashboard/types/psychologist.ts` | nuevo | `PsychologistResponse`, igual al DTO del backend. |
| `modules/psychologist-dashboard/api/psychologistsApi.ts` | nuevo | `getMyProfile()` → `GET /psychologists/me` con el Axios compartido. |
| `modules/psychologist-dashboard/views/PsychologistDashboardView.vue` | nuevo | Pantalla del panel. |
| `modules/psychologist-dashboard/routes.ts` | nuevo | Ruta `psychologist-dashboard`, vista diferida, `meta: { requiresAuth, roles: ['Psychologist'] }`. |
| `modules/psychologist-dashboard/index.ts` | nuevo | API pública del módulo. |
| `modules/auth/composables/useCurrentUser.ts` | nuevo | Usuario de sesión en memoria (sin Pinia). |
| `modules/auth/api/authApi.ts` | modificado | `login` guarda usuario; `logout` lo borra. |
| `modules/auth/components/LoginForm.vue` | modificado | Destino por rol cuando no hay `redirect`. |
| `modules/auth/index.ts` | modificado | Exporta `useCurrentUser`. |
| `modules/auth/views/SessionView.vue` | modificado | Etiqueta "Permiso de cuenta" correcta para `Psychologist`. |
| `app/router/index.ts` | modificado | Agrega rutas del módulo, guard por rol, títulos. |
| `app/layouts/mainLayout.config.ts` | modificado | `getSidebarNavigation(role)`; se conserva `sidebarNavigation` como lista por defecto. |
| `app/layouts/MainLayout.vue` | modificado | Usa la navegación según el rol. |

No cambian: `http.ts`, `UiShell`, `UiSidebar`, `global.css`, `AGENTS.md`, backend ni contratos.

## Citas de hoy (Fase 2)

Desde la Fase 2 el panel incluye una tarjeta "Citas de hoy" arriba de la ficha (detalle en la [spec de citas](../../appointments/specs/appointments.spec.md)). Es solo lectura (`AppointmentList` con `readonly`) y un botón "Ver agenda" lleva a `/agenda`. Se consulta con `GET /appointments/today` aparte de la ficha: si una falla, la otra se muestra igual; 401, 403 y 404 los atiende la consulta de la ficha, y la tarjeta se oculta cuando hay `404`. El botón del encabezado ("Actualizar información" o "Reintentar") recarga ambas consultas y se deshabilita mientras cualquiera está cargando. El resto del panel (ficha, estados y guard) no cambia.

## Resumen con contadores (Fase 5)

Arriba de "Citas de hoy" hay una sección "Resumen" con tarjetas de indicadores (`components/DashboardSummary.vue`). Cada tarjeta es un enlace. Detalle en la [spec de la Fase 5](../../../../../specs/patient-records.spec.md).

| Tarjeta | Muestra | Lleva a |
| --- | --- | --- |
| Citas de hoy | Total y pendientes, con los datos de `GET /appointments/today` que ya se consultaban. | `/agenda` |
| Con alerta crítica en el tamizaje | Alumnos con alerta, incluidas las del historial. | `/screenings?critical=true` |
| Grupos D, C, B, A y "Sin grupo" | `GroupBadge` y la cifra. | `/screenings?group=X` |

- `GET /screenings/summary` se consulta aparte. Si falla, solo esa sección muestra un `UiAlert danger`.
- "Actualizar información" recarga las tres consultas y se deshabilita mientras alguna carga.

## Sesión y rol

`session_exp` solo dice si hay sesión; `auth_token` es httpOnly. El rol se obtiene de `UserResponse.role`.

`useCurrentUser`:
- Estado en memoria a nivel de módulo (un `ref`), sin Pinia ni `localStorage`.
- `setCurrentUser(user)` y `clearCurrentUser()`.
- `ensureCurrentUser()`: devuelve el usuario en memoria; si no hay y la sesión está vigente, llama `GET /auth/me`. Reutiliza la petición en curso para no duplicarla.
- Llama a `/auth/me` directo con `http` (no con `me()` de `authApi`) para evitar una importación circular, porque `authApi` importa este composable.
- `login` lo llena; `logout` lo vacía. Si `session_exp` ya no es vigente, el guard lo vacía.

## Guard (`router.beforeEach`)

1. Ruta sin `requiresAuth`: pasa.
2. Sin sesión vigente: limpia marcador y va a `login` con `redirect` (comportamiento actual).
3. `await ensureCurrentUser()`.
   - `401`: va a `login`.
   - Otro error: en rutas sin `roles` pasa (la vista maneja su error); en rutas con `roles` va a `/`.
4. Si la ruta declara `meta.roles` y el rol del usuario no está incluido: redirige a `/` (`session`). Cualquier rol distinto de `Psychologist` queda bloqueado en `/psychologist`, sin llamar a la API de psicólogos.
5. Si no: pasa.

`afterEach`: título `Panel del psicólogo | TecNM` para `psychologist-dashboard`; los demás se conservan.

## Login

`LoginForm` ya usa `redirect` si es válido (`/^\/(?!\/)/`). Si no hay `redirect` y `login()` devuelve `role === 'Psychologist'`, el destino es `/psychologist`; en cualquier otro caso, `/`. No se cambia el manejo de errores ni la prevención de doble envío.

## Sidebar por rol

- `Psychologist`: "Panel" → `/psychologist`; "Mi información" → `/`.
- Resto de roles: la lista actual (`/#cuenta`, `/#identidad`, …) sin cambios.
- `UiNavLink`/`UiSidebar` marcan el enlace activo; no se crea navegación nueva.

## Vista `PsychologistDashboardView`

`UiBasePage fluid` con `title` = nombre del psicólogo y `description` = "Panel del psicólogo · {departamento}". Acción de encabezado: un solo `UiButton secondary`. Su texto es "Actualizar información" y cambia a "Reintentar" cuando la última consulta falló por red o `5xx`.

Al montar llama `getMyProfile()`. `isLoading` bloquea reentrada (`if (isLoading.value) return`). Mientras carga, el botón ("Actualizar información" o "Reintentar") queda deshabilitado y con `loading`. Una sola petición activa.

| Estado | Qué se ve |
| --- | --- |
| Cargando | `UiAlert info`: "Consultando tu ficha profesional…". `aria-busy` en el contenedor. |
| `200` | Fila de `UiBadge` y dos `UiCard` (abajo). |
| `404` | `UiAlert warning` con título "Ficha no vigente": "Tu cuenta tiene el permiso de psicólogo, pero no tiene una ficha vigente. Contacta al administrador del sistema." Sin tarjetas. Sin estado "Ficha inactiva": una ficha de baja es también `404`. |
| `403` | Redirige a `/` (el rol cambió). |
| `401` (sesión vencida estando en el panel) | Redirige a `login`. Lo hace el interceptor de `http.ts`: limpia el marcador `session_exp` y va a `login`. La vista no muestra alerta de error ni deja contenido de la ficha en pantalla; el `catch` de la vista ignora el `401` para no pisar la redirección. |
| Red o `5xx` | `UiAlert danger`: "No fue posible consultar tu ficha. Verifica tu conexión e intenta nuevamente." El botón del encabezado pasa a "Reintentar" y se deshabilita mientras carga. |

Contenido con `200`:
- Fila `UiLayout kind="row"`: `UiBadge info` "Psicólogo(a)" y `UiBadge success` "Ficha vigente".
- `UiCard` "Ficha profesional": Cédula profesional, Especialidad, Correo institucional.
- `UiCard` "Datos institucionales": Número de empleado, Puesto, Departamento, Fecha de ingreso (`dd/mm/aaaa`).
- Valor nulo o vacío: "No registrado".
- Textos en es-MX. Código en inglés.

## Diseño

Respeta `DESIGN.md`: azul marino TecNM, dorado y grises pizarra. Solo variables CSS del tema; **ningún hex ni `rgb()` en la vista**. Claro y oscuro salen de los tokens (`:root` y tema oscuro de `global.css`); la vista no define colores por tema.

### Componentes reutilizados (todos existentes; ninguno nuevo)

`UiBasePage`, `UiPageHeader` (vía `UiBasePage`), `UiCard`, `UiBadge`, `UiAlert`, `UiButton`, `UiLayout`. En el layout: `UiShell`, `UiSidebar`, `UiNavigation`/`UiNavLink`, `UiToggle` y `LogoutButton`, sin cambios.

### Tokens por elemento

| Elemento | Componente | Tokens |
| --- | --- | --- |
| Fondo de la página | `UiShell` | `--color-bg-main` |
| Sidebar | `UiSidebar` | `--color-bg-light`, `--color-border` |
| Enlace activo del sidebar | `UiNavLink` | fondo `--color-primary-subtle`, borde `--color-accent`, texto `--color-text-primary` |
| Título (nombre) | `UiPageHeader` | `--color-text-primary` |
| Descripción del encabezado | `UiPageHeader` | `--color-text-secondary` |
| Tarjetas | `UiCard` | fondo `--color-surface-white`, borde `--color-border` (radio 12 px), sombra `--card-shadow` |
| Título de tarjeta | `UiCard` | `--color-text-primary` |
| Etiqueta (`dt`) | CSS local | `--color-gray-600` |
| Valor (`dd`) | CSS local | `--color-text-primary` |
| "No registrado" | CSS local | `--color-text-muted` |
| Separador entre filas | CSS local | `--color-border-light` |
| Badge "Psicólogo(a)" | `UiBadge info` | `--color-info-badge`, `--color-info-text`, `--color-info-border` |
| Badge "Ficha vigente" | `UiBadge success` | `--color-success-badge`, `--color-success-text`, `--color-success-border` |
| Alerta de carga | `UiAlert info` | `--color-info-bg`, `--color-info-text`, `--color-info-border` |
| Alerta de ficha no vigente (404) | `UiAlert warning` | `--color-warning-bg`, `--color-warning-text`, `--color-warning-border` |
| Alerta de error | `UiAlert danger` | `--color-danger-bg`, `--color-danger-text`, `--color-danger-border` |
| Botón "Actualizar información" | `UiButton secondary` | tokens del propio componente; la vista no los redefine |
| Foco con teclado | global | `--color-border-focus` |

Dorado (`--color-accent`) solo aparece como acento del enlace activo, como en el resto del sistema; no se usa el estilo KPI porque no hay cifras que destacar.

El único CSS local es la lista `dt`/`dd` (mismo patrón que `identity-list` de `SessionView`, con los tokens de la tabla). Si se repite en otra vista, se promueve a componente compartido; con un solo uso no se abstrae.

### Responsive, tema y accesibilidad

- Escritorio: lista de dos columnas por tarjeta. Móvil (≤ 640 px, probar desde 375 px): una columna, tarjetas apiladas, sin scroll horizontal.
- Modo claro y oscuro: contraste correcto en ambos (alertas, badges y tarjetas usan tokens con variante oscura).
- Controles de al menos 44 px, foco visible, `prefers-reduced-motion` respetado (global).
- Estado de carga y errores con `role="status"` (ya lo aporta `UiAlert`) y `aria-busy`.
- Una sola acción: el botón se deshabilita mientras carga (regla de doble petición del AGENTS).

## Aceptación

- Login como `psicologo` sin `redirect` → aterriza en `/psychologist` con la ficha de Patricia Gómez Reyes (cédula `CED-9876543`).
- Login como `alumno` o `admin` → aterriza en `/`; escribir `/psychologist` redirige a `/`.
- Sin sesión, `/psychologist` redirige a `/login?redirect=/psychologist`; al entrar como psicólogo regresa al panel.
- Recargar `/psychologist` con sesión vigente mantiene el panel.
- Ficha con `is_active = false` o rol sin ficha → alerta `warning` en español, sin tarjetas y sin errores en consola.
- Sesión vencida estando en el panel: si `GET /psychologists/me` responde `401`, redirige a `/login` sin mostrar alerta de error ni datos de la ficha.
- Mientras carga, el botón "Actualizar información" o "Reintentar" está deshabilitado; pulsarlo repetidamente no genera más de una petición.
- Logout limpia el usuario en memoria; un login posterior con otro rol no hereda el sidebar anterior.
- El sidebar del psicólogo muestra "Panel" y "Mi información"; el de los demás roles no cambia.
- La vista no contiene colores literales.

## Verificación

- `npm --prefix frontend run build` (el repo usa npm; no se generan lockfiles nuevos).
- Desde `frontend`: `node scripts/check-layout.mjs`.
- Búsqueda de colores literales en los archivos nuevos o modificados: sin coincidencias de `#hex` ni `rgb(`.
- `node scripts/check-layout.mjs` debe pasar (obligatorio, no solo el build).
- Sidebar sin regresión: iniciar sesión con `alumno` y con `admin` y confirmar que el sidebar es idéntico al actual (Mi cuenta, Datos personales, Contacto, Domicilio, Emergencia) y que `/psychologist` los redirige a `/`.
- Revisión visual: claro, oscuro, 375 px y 1280 px, con `psicologo`, `alumno` y `admin`, más el `404` simulado en base de datos de desarrollo (revirtiendo el dato) y un `401` simulado (borrando la cookie de sesión o esperando expiración).
- Sin pruebas automatizadas de frontend en el repo; no se agrega framework de pruebas en esta fase.

## Deuda conocida

- **Llamada doble a `/auth/me`.** Tras recargar en `/`, el guard llama a `/auth/me` para conocer el rol y `SessionView` vuelve a llamarla para sus datos. No rompe nada (son lecturas), pero es una petición de más. Se deja así en la Fase 1 para no reescribir `SessionView`. Posible solución futura: que `SessionView` lea el usuario de `useCurrentUser` en lugar de pedirlo otra vez.
