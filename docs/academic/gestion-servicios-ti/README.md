# Documentación Académica

## Gestión de servicios de TI del Sistema de Psicología

| Campo | Dato |
| --- | --- |
| Materia | Fundamentos GI |
| Clave de la materia | [completar] |
| Docente | [completar] |
| Grupo / semestre | [completar] |
| Proyecto | Sistema de Psicología: agenda, tamizaje socioemocional, clasificación por grupo de atención y expediente del alumno |
| Institución | Tecnológico Nacional de México (TecNM) Campus Monclova |
| Área usuaria | Departamento de Psicología |
| Autor | Josue Alvarez |
| Marco de referencia | ITIL v4 |
| Fecha | [completar] |

> **Cómo leer este documento.** Cada mecanismo se marca como:
> - **Implementado hoy:** existe en el repositorio y se puede comprobar.
> - **Propuesto:** es un compromiso o mejora que todavía no existe.
>
> Los ejemplos de alumnos son ficticios, igual que los datos demo del repositorio. No se incluyen contraseñas ni claves.

### Contexto técnico (implementado hoy)

| Componente | Detalle verificado en el repositorio |
| --- | --- |
| Contenedores (`compose.yaml`) | `db` (PostgreSQL 15), `backend` (.NET 10, ASP.NET Core) y `frontend` (Vue 3 compilado, servido por nginx). |
| Puertos | Backend y frontend publican **solo en `127.0.0.1`**. Valores por defecto: 7001 (API) y 5173 (aplicación). En esta instalación se usan 6120 y 6110, fijados en `.env` por `scripts/setup-dev.sh`. La base no publica puerto: vive en la red interna `data`. |
| Salud | `db`: `pg_isready` cada 2 s. `backend`: `GET /api/health` cada 5 s. `frontend`: `GET /health` (nginx) cada 5 s. |
| Reinicio | `restart: unless-stopped` en los tres contenedores. |
| Arranque ordenado | `backend` espera a que `db` esté sano, y `frontend` espera a `backend` (`depends_on` con `condition: service_healthy`). |
| Datos | Volumen `identity_data` de PostgreSQL. `database.sql` y `seed-development.sql` solo se cargan al crear la base por primera vez. |
| Seguridad de sesión | JWT en la cookie httpOnly `auth_token`, con vigencia de 8 h (`Jwt:LifetimeHours`). En cada petición el backend vuelve a leer la cuenta y su rol desde la base. |
| Roles (`users.role`) | `Psychologist`, `User` y `Admin` (restricción `ck_users_role` de `database.sql`). |
| API | 25 endpoints documentados en [`docs/api-endpoints.md`](../../api-endpoints.md): 3 públicos, 3 para cualquier sesión y 19 solo para `Psychologist` con ficha vigente. |
| Pruebas | 4 scripts en `scripts/smoke/` contra la API real: 61, 85, 46 y 14 casos OK en la última corrida. |

---

## 1. Modelado del proyecto como servicio de TI

En ITIL v4 el **valor** se crea junto con el consumidor. Para eso, el servicio debe ser útil (*utilidad*, hace lo que se necesita) y confiable (*garantía*, funciona cuando se necesita, con la capacidad y la seguridad esperadas).

| Consumidor | Cómo usa el servicio hoy | Utilidad (fit for purpose) | Garantía (fit for use) | Valor entregado |
| --- | --- | --- | --- | --- |
| **Psicólogo(a)** del departamento (rol `Psychologist` con ficha vigente) | Inicia sesión en la aplicación web. | <ul><li>Agenda sus citas.</li><li>Importa las respuestas del formulario con una vista previa sin guardar.</li><li>Aplica instrumentos en consulta.</li><li>Ve el grupo de atención A/B/C/D con su "por qué".</li><li>Consulta el expediente y lo exporta a PDF.</li></ul> | <ul><li>Puntajes y alertas los calcula solo el backend.</li><li>Cada psicólogo ve únicamente sus citas y sus aplicaciones en consulta.</li><li>Las alertas críticas nunca se ocultan.</li><li>La importación es incremental y no duplica.</li><li>Pruebas automatizadas por script.</li></ul> | <ul><li>Detecta antes a los alumnos en riesgo.</li><li>Deja de capturar a mano los cinco instrumentos.</li><li>Prioriza la atención con una regla explícita y reproducible.</li></ul> |
| **Alumno(a)** | Contesta el **Google Form** de tamizaje, fuera del sistema. Si tiene cuenta (rol `User`), puede iniciar sesión y ver su ficha institucional ("Mi información", de la plantilla). | <ul><li>Un solo formulario con los cinco instrumentos.</li><li>Las preguntas no muestran nombres de instrumentos, para que no se sienta evaluado.</li><li>El formulario valida el formato de matrícula.</li></ul> | <ul><li>Si sus respuestas indican riesgo, el departamento lo sabe aunque el alumno se haya equivocado en la matrícula: la alerta aparece en "Revisar de inmediato".</li><li>Su resultado no se le presenta como diagnóstico.</li></ul> | Contacto oportuno del departamento cuando lo necesita. |
| Alumno(a): tamizaje **dentro** del sistema | **Planeado, no implementado.** Hoy el alumno no puede contestar un tamizaje dentro de la aplicación; el rol `User` no tiene pantallas de instrumentos. | — | — | — |
| **Administrador(a)** (rol `Admin`) | Inicia sesión y consulta el padrón institucional con `GET /api/people` (de la plantilla). | Consultar personas por matrícula, número de empleado o usuario. | <ul><li>Sesión segura y misma regla de matrícula que el resto del sistema.</li><li>**No hay pantalla de administración** para alta de psicólogos ni cambio de roles: hoy se hace con SQL versionado (ejemplo: `scripts/migrations/002-second-psychologist.sql`), con respaldo previo.</li></ul> | Datos institucionales consistentes para los demás servicios. |

---

## 2. Catálogo de servicios y SLA

### 2.1 Catálogo de servicios

Horario de atención del Departamento de Psicología: [completar]. Técnicamente, el servicio está disponible mientras el equipo que ejecuta Docker esté encendido.

| ID | Servicio | Usuarios | Horario | Dependencias críticas |
| --- | --- | --- | --- | --- |
| SRV-01 | **Autenticación y roles**: inicio y cierre de sesión, sesión de 8 h y acceso por rol (`/api/auth/*`). | Todos los roles | Horario de atención [completar] | Contenedores `backend` y `db`. Certificados en `.docker/certs`. Secretos en `.env` (`TECNM_JWT_SECRET`, `TECNM_DB_PASSWORD`). |
| SRV-02 | **Agenda y citas**: día y semana, crear cita, cerrarla, y evitar choques de horario del psicólogo y del alumno (`/api/appointments/*`). | Psicólogo | Horario de atención | SRV-01. Base de datos. Zona horaria de la clínica: `America/Monterrey`. |
| SRV-03 | **Importación de tamizajes**: plantilla CSV, vista previa sin guardar, confirmación incremental, historial de importaciones y regla de matrícula (`/api/screening-imports/*`). | Psicólogo | Horario de atención | SRV-01. **Google Forms y Hojas de cálculo** (servicio externo, cuenta del departamento). CSV de hasta 5 MB. Base de datos. |
| SRV-04 | **Aplicación de instrumentos en consulta**: GAD-7, PHQ-9A, CRIES-8, ASQ-A y ASSIST-A, con puntaje, nivel de riesgo y alerta crítica calculados en el backend (`/api/instruments`, `/api/assessments/*`). | Psicólogo | Horario de atención | SRV-01. Catálogo de instrumentos en la base. |
| SRV-05 | **Clasificación y panel**: grupo de atención A/B/C/D calculado al consultar, lista de Tamizajes con filtros y contadores del panel (`/api/screenings/*`). | Psicólogo | Horario de atención | SRV-03 y SRV-04 (datos de entrada). `GroupClassifier`. |
| SRV-06 | **Expediente con PDF**: datos del alumno, grupo y "por qué", historial cronológico y exportación a PDF en el navegador (`/api/patients/{id}/record`). | Psicólogo | Horario de atención | SRV-02, SRV-03, SRV-04 y SRV-05. Librería jsPDF del frontend. |

### 2.2 Acuerdo de nivel de servicio (SLA)

Los valores son **propuestos** para acordarse con el departamento. La columna "Mecanismo hoy" dice qué existe en el repositorio para respaldar cada métrica.

| Métrica | Valor propuesto | Mecanismo que lo respalda hoy | Estado |
| --- | --- | --- | --- |
| **Disponibilidad** | 99 % en el horario de atención [completar horario], medido por mes. | Healthchecks de los tres contenedores, `restart: unless-stopped` y arranque ordenado con `depends_on`. | **Parcial.** Hay recuperación automática ante caídas del proceso, pero **nadie mide la disponibilidad** y el servicio corre en un equipo local (puertos en `127.0.0.1`). Falta un servidor del campus y un monitor externo que consulte `/api/health` y registre las caídas. |
| **Tiempo de respuesta** | Pantallas de consulta (lista, expediente, panel): 2 s o menos en el 95 % de las peticiones. Importación de un CSV de hasta 5 MB: 30 s o menos. | Límites que acotan la carga: paginación de 10 a 50 alumnos, archivo de 5 MB como máximo y rango de agenda de 62 días como máximo. | **No implementado como medición.** No se registran tiempos de respuesta. Falta medir, por ejemplo con el registro de duración de peticiones de ASP.NET Core o con un script de carga. |
| **RTO** (tiempo para recuperar el servicio) | 4 h hábiles. | <ul><li>Reconstruir un contenedor: `docker compose up -d --build --no-deps <servicio>`.</li><li>Restaurar un respaldo `pg_dump` (procedimiento en 4.2).</li></ul> | **Parcial.** Los pasos existen y una restauración se probó una vez en un contenedor desechable (27/nov/2026, al probar la migración 006). **No se ha ensayado una recuperación completa sobre la base real** ni se ha medido su duración. |
| **RPO** (pérdida máxima de datos aceptada) | 24 h. | Respaldos con `pg_dump` **manuales**, antes de cada migración y dentro de `scripts/demo/preparar-demo.sh`. Se guardan fuera del repositorio, en `C:\Users\<usuario>\tecnm-backups\`. | **No se cumple hoy.** No hay respaldo periódico: el RPO real es el tiempo desde el último respaldo manual. Falta una tarea programada (Programador de tareas de Windows o `cron`) con `pg_dump`, verificación y retención. |
| **Verificación de respaldos** | Cada respaldo se comprueba al crearse, y se hace una prueba de restauración al mes en un contenedor desechable. | `preparar-demo.sh` rechaza el respaldo si no contiene la línea `PostgreSQL database dump complete`. | **Parcial.** La comprobación al crear existe solo en ese script. La prueba de restauración periódica no existe; se hizo una vez de forma manual. |
| **Alertas críticas visibles** (garantía funcional) | El 100 % de las respuestas críticas (PHQ-9A ítem 9 o ASQ-A pregunta 5) aparece en "Revisar de inmediato" o en el grupo D. | Casos automatizados en `scripts/smoke/screenings-cases.mjs`: I12+I25 (alertas en filas rechazadas) y M11 (matrícula inválida con alerta). `classification-cases.mjs` cubre la regla 1 (toda alerta lleva a D). | **Implementado y probado** en cada corrida de las pruebas. No es una medición en producción. |

---

## 3. Modelado de procesos (BPMN con Mermaid)

Los diagramas usan `flowchart` de Mermaid con carriles (`subgraph`), una aproximación a BPMN que GitHub dibuja directamente.

### 3.a Flujo del tamizaje

```mermaid
flowchart TB
    subgraph LANE_AL["Alumno"]
        A1["Contesta el Google Form de tamizaje"]
    end
    subgraph LANE_GG["Google Forms y Hojas de cálculo"]
        G1["Guarda la respuesta en la hoja vinculada"]
    end
    subgraph LANE_PS["Psicólogo"]
        P1["Descarga el CSV completo de la hoja"]
        P2["Sube el CSV en Importar respuestas"]
        P3{"¿Hay errores que bloquean?"}
        P4["Corrige el CSV o el formulario"]
        P5{"¿Hay filas nuevas?"}
        P6["Confirma la importación"]
        P7["Consulta la lista de Tamizajes"]
        P8["Nada que guardar"]
    end
    subgraph LANE_BE["Sistema - backend"]
        B1["Vista previa sin guardar: valida matrícula, columnas y respuestas, calcula puntajes y alertas"]
        B2["Revalida el archivo y guarda solo las filas nuevas"]
        B3["Guarda puntajes, niveles de riesgo y alertas críticas"]
        B4["Calcula el grupo A, B, C o D al consultar"]
    end
    A1 --> G1
    G1 --> P1
    P1 --> P2
    P2 --> B1
    B1 --> P3
    P3 -->|"Sí"| P4
    P4 --> P2
    P3 -->|"No"| P5
    P5 -->|"No"| P8
    P5 -->|"Sí"| P6
    P6 --> B2
    B2 --> B3
    B3 --> P7
    P7 --> B4
```

Valor de cada punto de decisión:

- **¿Hay errores que bloquean?** Si una columna de PHQ-9A o ASQ-A no se reconoce, no se permite confirmar. Así se evita importar un tamizaje que podría **perder una alerta crítica** por una columna mal leída.
- **¿Hay filas nuevas?** El CSV se importa completo cada vez; el sistema solo guarda lo nuevo (misma matrícula y marca temporal = "Ya importada"). Evita **duplicar** aplicaciones y le permite al psicólogo reimportar sin miedo.
- **Vista previa sin guardar** (antes de decidir): el psicólogo ve los errores por fila y las alertas antes de comprometer datos. Reduce los cambios sin control sobre la información clínica.
- **Grupo al consultar** (no es una decisión del psicólogo, pero define el resultado): el grupo no se guarda, se recalcula con los datos visibles. Siempre refleja la aplicación más reciente y no queda desactualizado.

### 3.b Atención de una alerta crítica

```mermaid
flowchart TB
    subgraph LANE_AL["Alumno"]
        A1["Responde con riesgo el ítem 9 del PHQ-9A o la pregunta 5 del ASQ-A"]
    end
    subgraph LANE_SI["Sistema"]
        S1["Detecta la respuesta crítica al revisar el CSV"]
        S2{"¿La fila es válida?"}
        S3["Muestra la alerta en Revisar de inmediato con el motivo de rechazo. La fila no se guarda"]
        S4["Guarda la aplicación con alerta crítica"]
        S5["Al consultar, el alumno queda en el grupo D"]
        S6["Alerta roja fija en lista, detalle, expediente y PDF"]
    end
    subgraph LANE_PS["Psicólogo"]
        P1["Identifica al alumno y corrige la fila"]
        P2["Vuelve a importar el CSV"]
        P3["Revisa el grupo de atención y el por qué"]
        P4["Agenda una cita de valoración"]
        P5["Aplica instrumentos en consulta"]
    end
    subgraph LANE_DP["Departamento de Psicología"]
        D1["Protocolo institucional y derivación urgente"]
    end
    A1 --> S1
    S1 --> S2
    S2 -->|"No: matrícula inválida u otro error"| S3
    S3 --> P1
    P1 --> P2
    P2 --> S1
    S2 -->|"Sí"| S4
    S4 --> S5
    S5 --> S6
    S6 --> P3
    P3 --> P4
    P4 --> P5
    P5 --> D1
```

Valor de cada punto de decisión:

- **¿La fila es válida?**
  - **Sí:** la aplicación se guarda con su alerta. El alumno pasa al grupo D (regla 1 de la clasificación), aunque la alerta sea de una respuesta antigua.
  - **No** (por ejemplo, matrícula fuera del formato "una letra y 8 o 9 dígitos"): la fila **no se guarda**, pero la alerta **sí se muestra** en "Revisar de inmediato" con el motivo. Un error de captura del alumno nunca oculta un riesgo.
  - **Limitación:** esa alerta de una fila rechazada solo vive en la pantalla de la importación (y como número en `critical_count`). Si el psicólogo no corrige y reimporta, el alumno no queda registrado en el grupo D.
- **Alerta roja fija:** no tiene botón de cerrar y aparece en todas las vistas, incluido el PDF. Garantiza que cualquier psicólogo que consulte al alumno la vea.
- **Protocolo institucional:** la acción sugerida para el grupo D es "Protocolo institucional + derivación urgente". El protocolo lo define el departamento; el sistema solo lo muestra. **No existe** todavía la función de "dar por atendida" una alerta (decisión D-3 pendiente con el departamento).

---

## 4. Estrategia y gestión del servicio

### 4.1 Gestión de incidentes y solicitudes

**Prioridades.** Los tiempos son **propuestos**; hoy no existe herramienta de tickets ni registro formal de incidentes.

| Prioridad | Definición | Ejemplos de este sistema | Primera respuesta (propuesta) | Resolución o solución temporal (propuesta) |
| --- | --- | --- | --- | --- |
| **P1 Crítica** | Riesgo para un alumno, o servicio completo caído en horario de atención. | <ul><li>Una **alerta crítica no se muestra**.</li><li>El `backend` está en estado `unhealthy` y nadie puede iniciar sesión.</li><li>Pérdida o corrupción de datos.</li></ul> | 30 min | 4 h. Solución temporal para la alerta: revisar a mano en el CSV las columnas del ítem 9 del PHQ-9A y de la pregunta 5 del ASQ-A. |
| **P2 Alta** | Un servicio clave no funciona, sin riesgo directo. | <ul><li>**Falla la importación** (no se puede confirmar).</li><li>El expediente o el PDF no cargan.</li><li>La agenda no guarda citas.</li></ul> | 2 h | 1 día hábil |
| **P3 Media** | Funciona con errores menores o con una solución alternativa. | <ul><li>Un contador del panel no coincide con la lista.</li><li>Un texto o un formato del PDF incorrecto.</li><li>Problema visual en modo oscuro o en móvil.</li></ul> | 1 día hábil | 5 días hábiles |
| **P4 Baja / solicitud** | Petición planificable, no es una falla. | <ul><li>**Ajuste de un rol** o alta de un psicólogo.</li><li>Cambio de un texto de ayuda.</li><li>Actualizar la validación del Google Form.</li></ul> | 2 días hábiles | Según la gestión de cambios (4.2) |

**Flujo de atención** (comandos reales; en Git Bash desde la raíz del repositorio):

1. **Registrar** el reporte: quién, pantalla, hora, mensaje en pantalla y matrícula **ficticia** si se trata de pruebas. Nunca se registran datos reales del alumno fuera del sistema.
2. **Ver el estado de los contenedores:**
   ```bash
   docker compose ps
   ```
3. **Revisar los registros** del servicio afectado:
   ```bash
   docker compose logs backend --tail=200
   docker compose logs frontend --tail=100
   docker compose logs db --tail=100
   ```
4. **Probar la salud** de cada parte (puertos de esta instalación; por defecto son 7001 y 5173):
   ```bash
   curl -k https://localhost:6120/api/health
   curl -k https://localhost:6110/health
   docker compose exec db pg_isready -U tecnm_app -d tecnm_identity
   ```
5. **Restablecer** el servicio:
   ```bash
   docker compose restart backend                    # reinicio simple
   docker compose up -d --build --no-deps backend    # reconstruir solo ese contenedor
   ```
   **Nunca** se usa `docker compose down -v`: borra el volumen de la base.
6. **Verificar** con las pruebas automatizadas antes de dar por cerrado:
   ```bash
   node scripts/smoke/screenings-cases.mjs
   ```
   Según el módulo, también `assessments-cases.mjs`, `classification-cases.mjs` o `patient-records-cases.mjs`.
7. **Cerrar e informar** al usuario. Si la causa requiere un cambio de código o de datos, pasa a la gestión de cambios (4.2).

**Solicitudes de servicio** (P4), por ejemplo dar de alta a un psicólogo o ajustar un rol:
- Hoy **no hay pantalla de administración**. Se hacen con un script SQL versionado en `scripts/migrations/`, como `002-second-psychologist.sql`, que es aditivo y repetible.
- Siempre con respaldo previo, siguiendo el proceso de cambios.

**Niveles de escalamiento:**

| Nivel | Quién | Atiende |
| --- | --- | --- |
| N1 | Psicólogo(a) usuario | Reporta, recarga la página, vuelve a iniciar sesión, reintenta con otro archivo. |
| N2 | Responsable técnico del sistema (autor del proyecto, Josue Alvarez) | Diagnóstico con los comandos anteriores, corrección, pruebas y cambios. |
| N3 técnico | Docente responsable de la plantilla base: [completar] | Fallas en archivos compartidos de la plantilla (autenticación, componentes, `seed-development.sql`). |
| N3 funcional | Jefatura del Departamento de Psicología: [completar] | Decisiones clínicas: reglas de clasificación, protocolo de alertas, textos del formulario. |

### 4.2 Gestión de cambios

Este es el proceso que **realmente se ha seguido** en el proyecto; queda registrado en `CLAUDE.md`, en las specs y en el historial de commits.

| Paso | Qué se hace | Evidencia o comando |
| --- | --- | --- |
| 1. Spec primero | Se escribe o actualiza la spec (`specs/*.spec.md`) con las decisiones abiertas, y se espera la aprobación antes de programar. | Ejemplos: `specs/classification.spec.md` y `specs/student-number.spec.md`. |
| 2. Respaldo | Respaldo completo de la base, **fuera del repositorio**, comprobando que terminó bien. | Ver bloque A. |
| 3. Migración aditiva | Script numerado en `scripts/migrations/` (`001` a `006`), en una sola transacción, repetible y sin borrar columnas. Antes se prueba en un contenedor desechable con una copia del respaldo. | Ver bloque B. |
| 4. Compilar | Frontend, revisión de estructura y backend. | Ver bloque C. |
| 5. Pruebas | Los cuatro scripts contra la API real. Cada script crea datos ficticios y al final borra solo lo que creó. | Ver bloque D. |
| 6. Desplegar solo lo afectado | Se reconstruye solo el contenedor que cambió; la base no se toca. | `docker compose up -d --build --no-deps frontend` (o `backend`) |
| 7. Registrar | El autor hace el commit a mano, con mensaje en español. | Historial de `git log`. |
| 8. Reversión | El código se revierte con git y se reconstruye el contenedor. Los datos se recuperan restaurando el respaldo del paso 2. | Ver bloque E. |

**A. Respaldo** (paso 2):
```bash
B="$HOME/tecnm-backups/tecnm_identity_antes_de_cambio_$(date +%Y%m%d_%H%M%S).sql"
docker exec tecnm-identity-postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' > "$B"
grep -q "PostgreSQL database dump complete" "$B" && echo "Respaldo completo: $B"
```

**B. Migración** (paso 3):
```bash
docker exec -i tecnm-identity-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < scripts/migrations/006-student-number-format.sql
```

**C. Compilación** (paso 4):
```bash
cd frontend && npm run build && node scripts/check-layout.mjs && cd ..
dotnet build backend/TecNM.Api.csproj
```

**D. Pruebas** (paso 5):
```bash
node scripts/smoke/assessments-cases.mjs
node scripts/smoke/screenings-cases.mjs
node scripts/smoke/classification-cases.mjs
node scripts/smoke/patient-records-cases.mjs
```

**E. Reversión de datos** (paso 8). Es un **procedimiento propuesto**: se probó restaurar en un contenedor desechable, **no sobre la base real**. Se hace con los contenedores de aplicación detenidos:
```bash
docker compose stop frontend backend
docker exec tecnm-identity-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'
docker exec -i tecnm-identity-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < "$B"
docker compose start backend frontend
```

**Tipos de cambio:**

| Tipo | Ejemplo | Aprobación |
| --- | --- | --- |
| Estándar (bajo riesgo, repetible) | Reconstruir el frontend por un cambio de texto; preparar la demo con `bash scripts/demo/preparar-demo.sh`, que hace su propio respaldo. | Ya aprobado por el procedimiento. |
| Normal | Nueva regla de negocio con migración (por ejemplo, la regla de matrícula y la migración 006). | Aprobación de la spec por el autor; decisiones clínicas por el departamento. |
| Emergencia | Corrección para una alerta crítica que no se muestra (P1). | Se aplica y se documenta después en la spec, siempre con respaldo previo. |

---

## 5. Limitaciones y trabajo futuro

Lo siguiente **no está implementado** o es solo una propuesta:

| Tema | Situación hoy | Qué haría falta |
| --- | --- | --- |
| **Monitoreo** | Solo healthchecks de Docker y `docker compose logs`. No hay métricas, alertas ni tablero. La disponibilidad y el tiempo de respuesta del SLA no se miden. | Un monitor externo de `/api/health` con registro de caídas, y medir la duración de las peticiones en el backend. |
| **Respaldos automáticos** | Solo manuales (antes de cada cambio y en `preparar-demo.sh`). No hay retención ni copia fuera del equipo. | Tarea programada diaria con `pg_dump`, verificación de la línea final, retención (por ejemplo 30 días) y copia en otro medio; prueba de restauración mensual. |
| **Despliegue automatizado** | Manual con `docker compose`. No hay CI/CD (no existe `.github/`) y el servicio corre en un equipo local, con puertos solo en `127.0.0.1`. | Servidor del campus, certificados institucionales y un pipeline que compile, corra las pruebas y despliegue. |
| **Seguimiento de casos** | No existe: falta la tabla `patient_follow_ups`, las preconsultas, las sesiones, la derivación y el cierre del caso del programa SOMOS. Tampoco existe "dar por atendida" una alerta (D-3). | Fase posterior, previa spec y aprobación del departamento. |
| **Tamizaje del alumno dentro del sistema** | Planeado, **no implementado**. El alumno contesta un Google Form externo; el rol `User` no tiene pantallas de instrumentos. | Pantallas para el rol `User`, consentimiento informado y reglas de privacidad acordadas con el departamento. |
| **Administración** | Sin pantalla para altas de psicólogos ni cambios de rol; se hace con SQL versionado. | Módulo de administración para el rol `Admin`. |
| **Registro de incidentes** | Sin herramienta de tickets. | Un registro mínimo (por ejemplo, una hoja o un tablero del departamento) con prioridad, fechas y causa. |
| **Alertas de filas rechazadas** | Solo se ven en la pantalla de la importación; no quedan guardadas, salvo el total en `critical_count`. | Guardar esas alertas para revisarlas después aunque se cierre la pantalla. |
| **Pruebas de la plantilla** | `scripts/check-identity.py` (de la plantilla) espera 6 tablas y falla porque el proyecto agregó más. | Actualizarlo de acuerdo con el docente. |
