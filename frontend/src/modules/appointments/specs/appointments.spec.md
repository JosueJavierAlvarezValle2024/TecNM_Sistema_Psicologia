# Agenda y citas (frontend, Fase 2)

Contrato de API: [specs/appointments.spec.md](../../../../../specs/appointments.spec.md). Reglas visuales: [DESIGN.md](../../../../DESIGN.md) y [componentes](../../../shared/components/specs/components.spec.md). Panel previo: [psychologist-dashboard.spec.md](../../psychologist-dashboard/specs/psychologist-dashboard.spec.md).

> Estado: **aprobada e implementada** (decisiones resueltas en el contrato).

## Alcance

- Ruta `/agenda` ("Agenda"): citas en vista **Día** o **Semana**, con tarjetas de cita, cambio de estado y botón para agendar.
- "Citas de hoy" en el panel del psicólogo (`/psychologist`), para verlas al entrar al sistema.
- Formulario para agendar con búsqueda de alumno.
- Solo rol `Psychologist` (mismo guard por `meta.roles` de la Fase 1).
- Fuera de alcance: reagendar, citas recurrentes, notas clínicas, expediente.

## Archivos

| Archivo | Estado | Función |
| --- | --- | --- |
| `modules/appointments/specs/appointments.spec.md` | nuevo | Esta spec. |
| `modules/appointments/types/appointment.ts` | nuevo | `AppointmentResponse`, `AppointmentStatus`, `StudentSearchResult`, `CreateAppointmentRequest`. |
| `modules/appointments/api/appointmentsApi.ts` | nuevo | `getToday`, `getAppointments(from, to)`, `searchStudents(q)`, `createAppointment`, `updateStatus`. |
| `modules/appointments/utils/clinicTime.ts` | nuevo | Fechas y horas en `America/Monterrey` con `Intl` (hoy, inicio de semana, formato de hora y día). |
| `modules/appointments/utils/appointmentStatus.ts` | nuevo | Etiqueta en español y tono del `UiBadge` de cada estado. |
| `modules/appointments/components/AppointmentCard.vue` | nuevo | Tarjeta de una cita (hora, alumno, motivo, estado y acciones). Específica del módulo: no existe equivalente compartido; compone `UiCard`, `UiBadge` y `UiButton`. |
| `modules/appointments/components/AppointmentList.vue` | nuevo | Lista de tarjetas con estado vacío; la usan el panel y la agenda. |
| `modules/appointments/components/AppointmentFormDialog.vue` | nuevo | Formulario de cita dentro de `UiDialog`, con búsqueda de alumno. |
| `modules/appointments/components/AppointmentDialog.vue` | nuevo | Envoltorio de `UiDialog` para los diálogos de citas: pone el cuerpo y las acciones en un `stack` para separarlos 24 px (`gap-6` de `DESIGN.md`). Un solo lugar para esa regla. |
| `modules/appointments/components/StatusChangeDialog.vue` | nuevo | Confirmación de cambio de estado con notas opcionales, dentro de `AppointmentDialog`. |
| `modules/appointments/views/AgendaView.vue` | nuevo | Pantalla de la agenda (Día/Semana). |
| `modules/appointments/routes.ts` | nuevo | Ruta `agenda`, vista diferida, `meta: { requiresAuth, roles: ['Psychologist'] }`. |
| `modules/appointments/index.ts` | nuevo | API pública: `appointmentRoutes`, `AppointmentList`, `AppointmentFormDialog`, `getToday`, tipos. |
| `app/router/index.ts` | **modificado (Fase 1)** | Agrega `appointmentRoutes` a los hijos y el título "Agenda \| TecNM". |
| `app/layouts/mainLayout.config.ts` | **modificado (Fase 1)** | Sidebar del psicólogo: agrega "Agenda". |
| `modules/psychologist-dashboard/views/PsychologistDashboardView.vue` | **modificado (Fase 1)** | Agrega tarjeta "Citas de hoy" arriba de la ficha. |
| `modules/psychologist-dashboard/specs/psychologist-dashboard.spec.md` | **modificado (Fase 1)** | Documenta la tarjeta "Citas de hoy". |

Cambios a la Fase 1 (solo estos cuatro, aditivos): no se altera guard, login, `useCurrentUser`, estados 401/403/404 ni la ficha. No cambian `http.ts`, los componentes `Ui*`, `global.css`, `AGENTS.md` ni el backend.

## Pantallas

### Panel: "Citas de hoy"
`UiCard` titulada "Citas de hoy" con `AppointmentList` y un `UiButton secondary` "Ver agenda". Una sola consulta a `GET /appointments/today` al montar, independiente de la consulta de la ficha: si una falla, la otra se muestra igual. Vacío: `UiCallout` "No tienes citas para hoy." Error: `UiAlert danger` y el botón "Actualizar información" del encabezado reintenta ambas.

### Agenda (`/agenda`)
- Encabezado (`UiBasePage fluid`): título "Agenda"; acciones: `UiButton primary` "Agendar cita".
- Barra: dos `UiChip` ("Día" y "Semana", uno `pressed`) y navegación `UiButton secondary` "Anterior", "Hoy", "Siguiente". **Etiqueta de texto del periodo, siempre visible** junto a la navegación (también mientras carga, con error o sin citas), con el mes en español (es-MX) calculado en la zona de la clínica: vista Día "Domingo, 22 de noviembre" (solo la primera letra en mayúscula; el resto en minúscula, sin `text-transform: capitalize`, que pondría mayúscula a cada palabra); vista Semana "16 al 22 de noviembre de 2026" (lunes a domingo), o "30 de noviembre al 6 de diciembre de 2026" si la semana cruza de mes. Solo se oculta con el aviso de ficha no vigente (`404`), donde no hay agenda. El botón "Hoy" regresa al día actual (en Semana, a la semana que lo contiene).
- **Día:** una columna con las citas del día seleccionado, ordenadas por hora.
- **Semana:** lunes a viernes, una columna por día (encabezado con día y número, y conteo de citas) con sus tarjetas; sábado y domingo aparecen solo si ese día tiene citas, para que ninguna quede oculta. Las semanas van de lunes a domingo. En pantallas medianas (≤ 1100 px) las columnas pasan a dos por fila y en móvil (≤ 640 px) los días se apilan.
- Cada cambio de periodo o de vista hace **una** consulta `GET /appointments?from&to`.
- Tras agendar, la agenda **salta al día de la cita nueva** (en Semana, a la semana que lo contiene), recarga y avisa con `UiToast` "Cita agendada para el lunes, 23 de noviembre.". El formulario entrega la cita creada a la vista (`created` con la `AppointmentResponse`) para saber a qué día ir. Tras cambiar un estado se recarga el periodo visible.

### Tarjeta de cita
Hora de inicio y fin, nombre del alumno, matrícula y carrera, motivo, `UiBadge` de estado y, si la cita es `Scheduled`, acciones "Completada", "No asistió" y "Cancelar" (`UiButton secondary`/`danger`). "Completada" y "No asistió" se deshabilitan mientras la hora de inicio no haya pasado.

### Formulario de cita (`AppointmentDialog`, sobre `UiDialog`)

> `UiDialog` es un componente de la plantilla del docente y no separa el cuerpo de las acciones: sus 24 px salen de la regla `dialog p`, que solo aplica si el cuerpo termina en un párrafo. Para no modificar la plantilla, ambos diálogos de citas usan `AppointmentDialog`, que coloca el cuerpo y las acciones en un `UiLayout kind="stack"` (24 px, `gap-6`). Sin valores de espaciado propios.

- **Alumno:** `UiField` de búsqueda ("Buscar por matrícula o nombre") con lista de resultados seleccionable; mínimo 2 caracteres, espera ~300 ms al escribir y descarta respuestas viejas. El alumno elegido se muestra con un botón "Cambiar".
- **Fecha** (`UiField type="date"`, no anterior a hoy), **Hora** (`UiField type="time"`, `step` de 15 min), **Duración** (`UiField as="select"`: 30, 45, 60 y 90 min; 60 por defecto) y **Motivo** (`UiField as="textarea"`, máx. 500).
- Validación en el cliente con mensajes bajo cada campo; el servidor sigue siendo la autoridad.
- Acciones: `UiButton primary` "Agendar cita" y `UiButton secondary` "Cancelar". Mientras envía: `isSubmitting` bloquea reentrada, el botón queda `loading` y `disabled`, y los campos `disabled`.
- Éxito: cierra el diálogo, `UiToast` "Cita agendada." y recarga.
- `409`: error en el formulario con el mensaje de la API, que nombra la cita que choca (por ejemplo "Ya tienes una cita de 10:00 a 11:00 con Alex Moreno Vega."); si el que choca es el alumno con otro psicólogo, el mensaje de la API es genérico ("El alumno ya tiene una cita en ese horario.") y se muestra tal cual; si no viniera mensaje, "Ya tienes una cita en ese horario." `400`: el mensaje que devuelve la API. Otros: "No fue posible agendar la cita. Intenta nuevamente."

### Cambio de estado (`UiDialog`)
Título según acción ("Marcar como completada", "Marcar como no asistió", "Cancelar cita"), `UiField as="textarea"` "Notas (opcional)" y botones "Volver" y el de confirmar (texto según la acción). Usa `AppointmentDialog`, así que entre el cuadro de notas y los botones hay el paso de 24 px que `DESIGN.md` llama `gap-6` (sin valores de espaciado propios). Mismo bloqueo de doble envío. `409` (cita ya cerrada) y `404`: aviso y recarga del periodo.

## Estados de las consultas

| Caso | Comportamiento |
| --- | --- |
| Cargando | `UiAlert info` "Consultando tus citas…", `aria-busy`. |
| Sin citas | `UiCallout`: "No tienes citas en este periodo." |
| `401` | El interceptor redirige a login; la vista no muestra error. |
| `403` | Redirige a `/` (el rol cambió). |
| `404` | `UiAlert warning` "Ficha no vigente": la misma explicación del panel; sin lista ni botón "Agendar cita". |
| Red o `5xx` | `UiAlert danger` y el botón de reintento queda deshabilitado mientras carga. |

## Zona horaria

El navegador no decide la zona: todo se calcula y se muestra con `timeZone: 'America/Monterrey'` (`Intl.DateTimeFormat`). El cliente manda `date` y `time` de la clínica; la API devuelve `scheduledAt` con offset y la vista lo formatea en esa zona.

## Sidebar

Psicólogo: "Panel" (`/psychologist`), "Agenda" (`/agenda`) y "Mi información" (`/`). Los demás roles no cambian.

## Diseño

Respeta `DESIGN.md`: azul marino TecNM, dorado y grises pizarra. Solo variables CSS del tema; ningún hex ni `rgb()`. Claro, oscuro y móvil salen de los tokens.

### Componentes reutilizados
`UiBasePage` (con `UiPageHeader`), `UiCard`, `UiBadge`, `UiAlert`, `UiCallout`, `UiButton`, `UiChip`, `UiField`, `UiDialog`, `UiToast`, `UiLayout`. Layout: `UiShell`, `UiSidebar`, `UiNavigation`/`UiNavLink`, sin cambios.

Componentes nuevos (todos del módulo, ninguno compartido): `AppointmentCard`, `AppointmentList`, `AppointmentFormDialog`, `StatusChangeDialog` y `AppointmentDialog` (envoltorio de `UiDialog`, que no se modifica). Se justifican porque no existe equivalente: son composición de componentes `Ui*` con lógica de citas. El selector de alumno es un `UiField` con una lista de resultados; no existe combobox compartido, y con un solo uso no se crea uno.

### Tokens por elemento

| Elemento | Componente | Tokens |
| --- | --- | --- |
| Fondo de página | `UiShell` | `--color-bg-main` |
| Tarjeta de cita | `UiCard` | fondo `--color-surface-white`, borde `--color-border`, sombra `--card-shadow` |
| Hora de la cita | CSS local | `--color-text-primary` (negrita) |
| Nombre del alumno | CSS local | `--color-text-primary` |
| Motivo | CSS local | `--color-text-secondary` |
| Matrícula y carrera | CSS local | `--color-text-muted` |
| Estado `Scheduled` | `UiBadge info` | `--color-info-badge`, `--color-info-text`, `--color-info-border` |
| Estado `Completed` | `UiBadge success` | `--color-success-badge`, `--color-success-text`, `--color-success-border` |
| Estado `NoShow` | `UiBadge warning` | `--color-warning-badge`, `--color-warning-text`, `--color-warning-border` |
| Estado `Cancelled` | `UiBadge danger` | `--color-danger-badge`, `--color-danger-text`, `--color-danger-border` |
| Encabezado de día (semana) | CSS local | texto `--color-text-primary`, separador `--color-border` |
| Conteo de citas por día | CSS local | `--color-text-muted` |
| Día de hoy (semana) | CSS local | borde superior `--color-accent` |
| Selector Día/Semana | `UiChip` | `pressed` con `--color-primary-subtle`; el resto lo define el componente |
| Resultado de búsqueda | CSS local | fondo `--color-surface-white`, borde `--color-border-medium`, opción resaltada `--color-primary-subtle`, texto `--color-text-primary` |
| Alerta de carga | `UiAlert info` | `--color-info-bg`, `--color-info-text`, `--color-info-border` |
| Alerta 404 | `UiAlert warning` | `--color-warning-bg`, `--color-warning-text`, `--color-warning-border` |
| Alerta de error | `UiAlert danger` | `--color-danger-bg`, `--color-danger-text`, `--color-danger-border` |
| Estado vacío | `UiCallout` | tokens del propio componente |
| Botón "Agendar cita" | `UiButton primary` | tokens del propio componente |
| Botones de acción | `UiButton secondary` / `danger` | tokens del propio componente |
| Campos del formulario | `UiField` | tokens del propio componente; error con `--color-danger` |
| Foco con teclado | global | `--color-border-focus` |

El dorado (`--color-accent`) solo aparece como acento del día actual y del enlace activo del sidebar, como en el resto del sistema.

### Responsive y accesibilidad
- Escritorio: semana con 5 columnas. Móvil (≤ 640 px, probar desde 375 px): día apilado y diálogos a ancho completo, sin scroll horizontal.
- Claro y oscuro con tokens; controles de al menos 44 px; foco visible; `prefers-reduced-motion` (global).
- `UiDialog` devuelve el foco al elemento previo; la lista de resultados es navegable con teclado (flechas, Enter, Escape) y usa roles `listbox`/`option`.
- Estados y errores con `role="status"` (vía `UiAlert`) y `aria-busy`.
- Una acción a la vez: ningún botón de envío queda activo mientras hay una petición en curso.

## Aceptación

- `psicologo` entra y ve "Citas de hoy" en el panel y "Agenda" en el sidebar.
- En `/agenda` alterna Día y Semana, navega semanas y vuelve a "Hoy".
- Agenda una cita buscando un alumno por matrícula o por nombre; aparece sin recargar la página.
- Un horario en choque del psicólogo muestra el mensaje con las horas y el alumno de la cita que choca; si el alumno ya tiene una cita a esa hora con otro psicólogo, muestra "El alumno ya tiene una cita en ese horario." (sin datos de la otra cita).
- Al agendar una cita en otra fecha, la agenda se mueve a ese día o a su semana y la cita se ve de inmediato.
- Se ve siempre en texto la fecha (Día) o el rango (Semana) con el mes en español, y "Hoy" vuelve al día actual.
- Cambia el estado de una cita; el badge cambia y las acciones desaparecen.
- La búsqueda no muestra alumnos dados de baja; con menos de 2 caracteres no consulta.
- `alumno` y `admin` no ven "Agenda" y son redirigidos a `/` si escriben `/agenda`.
- Doble clic en "Agendar cita" o en "Confirmar" genera una sola petición.
- La Fase 1 sigue igual: ficha, 401/403/404 del panel y redirección del login.
- Sin colores literales en los archivos nuevos o modificados.

## Verificación

- `npm --prefix frontend run build` y, desde `frontend`, `node scripts/check-layout.mjs`.
- Búsqueda de `#hex` y `rgb(` en el módulo `appointments` y en los archivos tocados: sin coincidencias.
- Revisión visual en claro, oscuro, 375 px y 1280 px con `psicologo`; con `alumno` y `admin` solo se confirma que el sidebar no cambió.
- Sin pruebas automatizadas de frontend en el repo; no se agrega framework de pruebas.
