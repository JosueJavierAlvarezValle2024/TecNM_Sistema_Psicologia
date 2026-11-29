# Regla de matrícula del alumno

> **Estado: APROBADA e IMPLEMENTADA (27/nov/2026).**
> - M-1 a M-8 se aprobaron como se recomendaron, con una **corrección a M-3**: el campus **no** tiene Ingeniería en Sistemas Computacionales. Sus 3 alumnos del seed pasan a Ingeniería Informática con letra `I`.
> - Condiciones del usuario: casos de `GET /api/people` para el seed y para matrículas inválidas; los dos caminos para actualizar el Google Form; y una importación en vivo de la demo que siempre genere filas nuevas.

## Regla

La matrícula es **una letra** (la de la carrera) seguida de **8 o 9 dígitos**: de 9 a 10 caracteres en total.

- Patrón: `^[A-Z][0-9]{8,9}$`.
- Solo letras A–Z y dígitos 0–9 ASCII: sin acentos, sin `Ñ` y sin dígitos de otros alfabetos.
- **Normalización**, siempre antes de validar, buscar y detectar duplicados:
  1. Quitar los espacios del inicio y del final (`Trim()`, que también quita el espacio de no separación que a veces pega Google Sheets).
  2. Pasar a mayúsculas (`ToUpperInvariant()`).

  No se quitan los espacios intermedios: `I 21500123` es inválida, para no adivinar lo que el alumno quiso escribir.
- Una matrícula que no cumple es **inválida e inexistente**: no se guarda, no se busca en la base y no se crea un alumno con ella.
- **No** se verifica que la letra coincida con la carrera. Solo se revisa el formato.

### Catálogo de letras conocidas (solo referencia)

Se guarda como constante junto a la regla. Sirve para los datos de prueba y la documentación; **no se usa para rechazar**. La validación acepta cualquier letra de la A a la Z.

| Letra | Carrera |
| --- | --- |
| N | Ingeniería Industrial |
| I | Ingeniería Informática |
| G | Ingeniería en Gestión Empresarial |
| M | Ingeniería Mecánica |
| H | Ingeniería en Energías Renovables |
| E | Ingeniería Electrónica |

El catálogo queda **N, I, G, M, H y E**, una letra por cada carrera del campus. El campus no tiene Ingeniería en Sistemas Computacionales (ISC): la carrera se eliminó de los datos (ver "Seed de la plantilla").

> **Nota:** el departamento no ha confirmado que la lista de letras esté completa. Si aparece una carrera nueva, se agrega aquí como referencia; la validación no cambia, porque acepta cualquier letra.

## Una sola fuente de verdad (backend)

Archivo nuevo `backend/Core/Rules/StudentNumbers.cs` (clase estática `StudentNumbers`):

```csharp
public const string Pattern = "^[A-Z][0-9]{8,9}$";
public const string FormatHint = "una letra (la de la carrera) seguida de 8 o 9 dígitos, por ejemplo I21500123";
public static readonly IReadOnlyDictionary<char, string> KnownProgramLetters;  // catálogo de referencia; no valida
public static string Normalize(string? raw);              // Trim + ToUpperInvariant ("" si es null)
public static bool IsValid(string normalized);            // Regex con [GeneratedRegex], CultureInvariant
public static bool TryNormalize(string? raw, out string normalized);  // normaliza y valida en un paso
```

Ningún otro archivo escribe el patrón ni la normalización. El frontend y el Google Form solo **avisan**; quien decide es el backend.

### Dónde se aplica (todos los lugares donde entra una matrícula)

| Entrada | Hoy | Con la regla |
| --- | --- | --- |
| Importación de tamizajes: `POST /api/screening-imports/preview` y `POST /api/screening-imports` (mismo `AnalyzeRowsAsync`) | `ToUpperInvariant()` y largo ≤ 20 | `StudentNumbers.Normalize` en la búsqueda en bloque, en la detección de duplicados del archivo y en cada fila; `IsValid` en cada fila. |
| Creación de alumnos nuevos (solo ocurre al confirmar una importación) | Igual que arriba | Solo con matrícula válida. Como la fila inválida es error, nunca llega a crear alumno. Además, `ConfirmAsync` vuelve a comprobar `IsValid` justo antes de `Students.Add`, como defensa. |
| `GET /api/people?studentNumber=` (módulo de la plantilla) | `Trim().ToUpperInvariant()` y busca | Normaliza con `StudentNumbers` y, si es inválida, responde **404** sin consultar la base (ver M-2). |
| Buscadores de texto libre (`q` de Tamizajes y del buscador de alumnos de la Agenda) | Búsqueda parcial por nombre o matrícula | **Sin cambio:** no reciben una matrícula sino un texto de búsqueda (por ejemplo "I25" o "López"). |
| Crear cita y aplicar instrumento | Reciben el id (UUID) del alumno, no la matrícula | Sin cambio. |

No hay otros endpoints que reciban una matrícula (revisado en todos los controllers).

### Fila de importación con matrícula inválida

- **Mensaje:** «Matrícula inválida: «{valor}». Debe ser una letra (la de la carrera) seguida de 8 o 9 dígitos, por ejemplo I21500123.».
  - Si falta: «Falta la matrícula.», igual que hoy.
  - Se elimina el mensaje de «más de 20 caracteres», que queda cubierto por el nuevo.
- La fila queda en **Error** y no se importa nada de ella. Al confirmar, cuenta en `errorRows` y las demás filas válidas sí se importan, igual que hoy con cualquier fila con error.
- **La alerta crítica no se pierde.** "Revisar de inmediato" ya revisa la celda crítica aunque la fila se rechace (`InErrorRow = true` y `RejectionReason` con el mensaje). Se muestra con la matrícula tal como se escribió (normalizada) y el nombre, para que el psicólogo identifique al alumno.
- **Duplicados dentro del archivo:** se comparan con la matrícula normalizada, así que `i21500123` e ` I21500123 ` son la misma.

### Base de datos

- La columna `student_number` (varchar 20) y el `CHECK` actual (mayúsculas y sin espacios) no cambian.
- **No** se agrega un `CHECK` de formato en PostgreSQL, para que la regla viva en un solo lugar (ver M-5).

## Frontend y formulario (solo avisan)

- **Pantalla "Importar respuestas":** una línea de ayuda «La matrícula debe ser una letra seguida de 8 o 9 dígitos, por ejemplo I21500123.». Los errores por fila ya los muestra la vista previa, con el mensaje del backend. No se valida en el navegador: el CSV lo revisa el servidor.
- **Google Form** (`scripts/google-form/crear-formulario-tamizaje.gs`):
  - La pregunta "Matrícula" pasa de `^[A-Za-z0-9]{1,20}$` a `^ *[A-Za-z][0-9]{8,9} *$`. Así acepta minúsculas y espacios alrededor, que el backend normaliza. Se usan espacios literales y no `\s`, porque dentro de una cadena de JavaScript `'\s'` se convierte en `s`.
- El README del formulario explica los dos caminos para un formulario ya creado: volver a generarlo con el script, o editar la validación a mano.
  - Texto de ayuda: «Una letra y 8 dígitos, como I21500123 (algunas matrículas tienen 9 dígitos).».
  - El encabezado de la sección conserva «escribe tu matrícula exactamente como aparece en tu credencial».

## Datos actuales que dejan de cumplir la regla

### Alumnos demo (CSV `docs/templates/` y base de datos)

Esquema de reemplazo: **`{letra de la carrera}{2 dígitos del año de ingreso}999{número de 3 dígitos}`**. Son 8 dígitos. El `999` marca que el dato es ficticio, y el número final conserva el de la matrícula anterior, así cada alumno sigue siendo reconocible. El correo cambia igual: `{matrícula en minúsculas}@demo-tamizaje.invalid`.

| Antes | Alumno | Carrera | Ingreso | Nueva | Correo nuevo |
| --- | --- | --- | --- | --- | --- |
| D2600001 | Valeria Cantú Ramos | Informática | 2025 | **I25999001** | i25999001@demo-tamizaje.invalid |
| D2600002 | Mateo Garza Leal | Industrial | 2024 | **N24999002** | n24999002@… |
| D2600003 | Camila Treviño | Gestión Empresarial | 2026 | **G26999003** | g26999003@… |
| D2600004 | Santiago Villarreal Ortiz | Mecánica | 2023 | **M23999004** | m23999004@… |
| D2600005 | Regina Elizondo Charles | Electrónica | 2025 | **E25999005** | e25999005@… |
| D2600006 | Emiliano Zertuche | Energías Renovables | 2024 | **H24999006** | h24999006@… |
| D2600007 | Ximena Siller | Informática | 2022 | **I22999007** | i22999007@… |
| D2600008 | Diego Rodríguez | Industrial | 2026 | **N26999008** | n26999008@… |
| D2600009 | Sofía Martínez | Gestión Empresarial | 2025 | **G25999009** | g25999009@… |
| D2600010 | Leonardo Hernández | Mecánica | 2024 | **M24999010** | m24999010@… |
| D2600011 | Renata Ibarra | Electrónica | 2023 | **E23999011** | e23999011@… |
| D2600012 | Gael Saucedo | Energías Renovables | 2025 | **H25999012** | h25999012@… |
| D2600013 | Andrea Montemayor Rangel | Industrial | 2024 | **N24999013** | n24999013@… |
| D2600014 | Bruno Cárdenas Lozano | Informática | 2026 | **I26999014** | i26999014@… |
| EJEMPLO0001 (fila de ejemplo de `tamizaje-plantilla.csv`) | Nombre Ficticio Ejemplo | Informática | 2025 | **I25999000** | sin cambio (`alumno.ficticio@ejemplo.invalid`) |

### Alumnos del seed (`seed-development.sql`, de la plantilla)

El campus no tiene Ingeniería en Sistemas Computacionales. Por eso los 3 alumnos pasan a **Ingeniería Informática**, con los mismos dígitos y la letra `I`:

| Antes | Ahora | Alumno (cuenta) | Carrera antes → ahora | Plan de estudios |
| --- | --- | --- | --- | --- |
| M20260001 | **I20260001** | Ana Sofía López García (`alumno`) | ISC → IINF | `ISIC-2010-224` → `IINF-2010-220` |
| M20240006 | **I20240006** | Alex Moreno Vega (`mixto`) | ISC → IINF | igual |
| M20220002 | **I20220002** | Diego Martínez Ruiz (`alumno.baja`) | ISC → IINF | igual |

- **La carrera era una tabla** (`programs`, fila `ISC` con id `30000000-…-0001`), no un texto. Solo la referenciaba `students.program_id`, con estos 3 alumnos.
  - En la **base nueva**, el seed ya no la crea y asigna a los alumnos la carrera `IINF` que crea `database.sql`.
  - En la **base actual**, la migración 006 reasigna a los alumnos y después borra la fila, porque ya nada la referencia. Si algo la referenciara, no la borra y lo avisa.
- **Otro texto con el nombre:** el título profesional de Alex Moreno en `employees.degree` decía "Ingeniería en Sistemas Computacionales". Pasa a "Ingeniería Informática", en el seed y en la 006.
- **El departamento "Sistemas y Computación"** (`departments`, código `SISTEMAS`) no es una carrera y no se cambió.

### Plan de estudios (`students.curriculum_code`)

Decisión del 28/nov/2026: se deja como está, sin cambios de código ni de datos.

- **Solo los 3 alumnos del seed** de la plantilla tienen plan de estudios: `IINF-2010-220`. Es el único código de Informática en la base; el antiguo `ISIC-2010-224` ya no existe.
- **Los alumnos que crea el importador de tamizajes lo dejan vacío** (`NULL`), porque el Google Form no pregunta el plan de estudios. Pasa con los 14 alumnos demo, de todas las carreras, con los de la importación en vivo y con cualquier alumno real que se importe.
- Vacío significa "no registrado". No se rellena con un código supuesto, porque no se conocen los planes de las demás carreras.
- Hoy ninguna pantalla del sistema muestra el plan de estudios. Solo aparece en la ficha completa de `GET /api/people`.

### Scripts de prueba (`scripts/smoke/`)

- **`screenings-cases.mjs`** genera `ZZT{6 hex}{nn}` y **`classification-cases.mjs`** genera `ZZG{6 hex}{nn}`. Ambos dejan de ser válidos.
- **Reemplazo:** `{letra}99{corrida de 4 dígitos}{nn}`. Son 8 dígitos; el año `99` marca la prueba y no choca con la demo (`…999…`). La letra es la de la carrera de cada fila: `I` para Informática (el valor por defecto). Para las filas que prueban una carrera inexistente se usa `I`, porque la letra no se valida contra la carrera.
- La limpieza sigue borrando **solo** lo de su corrida: `student_number ~ '^[A-Z]99{corrida}[0-9]{2}$'` y el dominio de correo de prueba (`@prueba-tamizaje.example` y `@prueba-grupos.example`), como hoy.
- **`patient-records-cases.mjs`:** `D2600005` pasa a `E25999005` y `M20260001` a `I20260001`. **`assessments-cases.mjs`** usa los alumnos del seed por su id, así que no cambia.
- **`classification-cases.mjs`:** usa `I98{corrida}{nn}` y busca con `q=I98{corrida}`.
- **`scripts/check-identity.py`** (de la plantilla): `M20260001` y `M20220002` pasan a `I…`.

### Demo (`scripts/demo/`)

- `preparar-demo.sql` y su `README.md` usan ahora las matrículas nuevas: las de la tabla y `I20260001`/`I20240006`.
- **Importación en vivo** (condición del usuario): el CSV demo ya está en la base, así que importarlo da "Ya importada". Por eso:
  - `docs/templates/tamizaje-demo-en-vivo.csv` trae 3 alumnos ficticios **nuevos**:
    - `I26999101` Paula Guerra (Informática)
    - `N24999102` Tomás Ochoa (Industrial)
    - `E25999103` Lucía Benavides (Electrónica), con alerta en PHQ-9A ítem 9
  - Sus correos son `@demo-en-vivo.invalid`.
  - `preparar-demo.sh` borra a esos 3 alumnos de la corrida anterior, con sus respuestas, aplicaciones importadas y la importación que solo los contenía. Si alguno tiene citas o aplicaciones en consulta, no lo borra y avisa.
  - Después genera `~/tecnm-demo/tamizaje-en-vivo-AAAAMMDD-HHMM.csv`, fuera del repo, con marcas temporales de hoy (hace 30, 20 y 10 minutos, hora de Monclova, tomada de la base).

### Documentos

- **Matrículas inválidas en documentos:** `specs/patient-records.spec.md` (ejemplos con `D2600005`) y `backend/Modules/Screenings/specs/screenings.spec.md` (`ZZTEST…`). Se cambian.
- **Ejemplos del plan** (`M20240001…M20240004`, en el bosquejo de pantalla): cumplen el formato y se dejan como están.
- **`README.md` y `docs/identity-model.md`:** citan `M20260001`, que es válida.
- **`docs/plan-sistema-psicologia.md`:**
  - En la sección 11 se agrega la regla y la nota de que el catálogo de letras no está confirmado como completo.
  - En la sección 12 se anota el cambio del seed (ISC eliminada; alumnos en Informática con `I`).

## Base existente: migración `scripts/migrations/006-student-number-format.sql`

1. **Respaldo** con `pg_dump` en `C:\Users\Jjav2\tecnm-backups\` antes de correrla (se verifica la línea "dump complete"). Nunca `down -v`.
2. **Una sola transacción**, solo con `UPDATE` de datos; no borra ni cambia columnas.
   - Cambia `student_number` y `institutional_email` de los 14 alumnos demo, según la tabla.
   - Solo actualiza filas que cumplan **las tres** condiciones: la matrícula vieja exacta, el correo `@demo-tamizaje.invalid` y el mismo nombre. No toca alumnos reales ni del seed.
3. **Es repetible.** Si ya se corrió (existen las matrículas nuevas y no las viejas), no hace nada. Si encuentra una mezcla rara (una matrícula nueva ya ocupada por otra persona), aborta sin guardar.
   - Para los 3 alumnos del seed, además, pasa a Informática (y su plan de estudios `ISIC-2010-224` → `IINF-2010-220`). Los identifica por su matrícula vieja y su nombre.
   - Cambia el título de Alex Moreno y borra la carrera `ISC` si ya nada la referencia.
4. **Al final lista toda matrícula de la base que siga sin cumplir el formato y no la cambia.** Si apareciera una real, se decide a mano.
5. **Bases nuevas:** `seed-development.sql` ya nace con los 3 alumnos en Informática y con `I…`, sin la carrera ISC. A `database.sql` solo se le cambió un comentario. Los alumnos demo entran por los CSV nuevos.

### Cómo sigue funcionando la demo

- Los ids (UUID) de los alumnos no cambian. Por eso respuestas, aplicaciones, citas, grupos y expedientes siguen ligados: solo cambia el texto de la matrícula y el correo.
- **Base existente:** se corre la migración 006 y después `bash scripts/demo/preparar-demo.sh`, que ya busca las matrículas nuevas.
- **Volver a importar** el `tamizaje-demo.csv` nuevo en una base migrada da "Ya importada" en todas las filas: misma matrícula y misma marca temporal.
- **Base nueva:** se importan los dos CSV nuevos y se corre `preparar-demo.sh`, igual que antes.
- Un CSV viejo con `D26…` ahora se rechaza fila por fila con el mensaje de formato. Es lo esperado.

## Casos de prueba nuevos (`screenings-cases.mjs`, bloque M)

Cada caso es una fila del CSV en la **vista previa** y en la **confirmación**:

| Caso | Matrícula enviada | Esperado |
| --- | --- | --- |
| M1 | `I25990101` (8 dígitos) | válida, se importa |
| M2 | `I259901012` (9 dígitos) | válida, se importa |
| M3 | `i25990103` (minúscula) | válida; se guarda como `I25990103` |
| M4 | `␠␠I25990104␠` (espacios alrededor) | válida; se guarda sin espacios |
| M5 | `25990105` (sin letra) | Error con el mensaje de formato |
| M6 | `259901060` (solo números, 9) | Error |
| M7 | `I2599010` (7 dígitos) | Error |
| M8 | `I2599010800` (10 dígitos tras la letra) | Error |
| M9 | `25990109I` (letra al final) | Error |
| M10 | `I2599-0110`, `Í25990110`, `I 25990110`, `IA5990110` (caracteres raros) | Error en las cuatro |
| M11 | Matrícula inválida + PHQ-9A ítem 9 = 3 | Fila en Error **y** aparece en "Revisar de inmediato" con `inErrorRow = true` y el motivo |
| M12 | `i25990101` en una fila y ` I25990101 ` en otra, con la misma marca temporal | "Fila duplicada en el archivo": se normaliza antes de deduplicar |
| M13 | Confirmar un archivo con M1–M10 | Solo se crean M1–M4 (4 alumnos); ninguna matrícula inválida llega a `students` |
| M14a | `GET /api/people?studentNumber=` con `I20260001`, `I20240006`, `I20220002` (seed) | 200, carrera Ingeniería Informática |
| M14b | ` i20260001 ` (minúscula y espacios) | 200 (se normaliza) |
| M14c | `M20260001X`, `I2026000`, `D2600001`, `20260001`, `I 20260001` | 404 |
| K6 | Pregunta «Matrícula» del Google Form (simulado) | patrón `^ *[A-Za-z][0-9]{8,9} *$`, acepta válidas y rechaza inválidas; ayuda con `I21500123` |

Los valores exactos usan la corrida del script en lugar de `9901`. Al final se corren los cuatro scripts (`assessments` 61, `screenings` 65 + M, `classification` 46 y `patient-records` 14), los builds, `check-layout.mjs` y se reconstruyen los contenedores.

## Archivos previstos (Etapa 2)

- **Backend:**
  - nuevo `backend/Core/Rules/StudentNumbers.cs`
  - `Modules/Screenings/ScreeningImportService.cs`
  - `Modules/People/PeopleController.cs` o `PeopleService.cs` (M-2)
  - `specs/screenings.spec.md`, `specs/people.spec.md` (M-2) y esta spec
- **Datos y scripts:**
  - `docs/templates/*.csv` (3)
  - `scripts/demo/preparar-demo.sql` y `README.md`
  - `scripts/smoke/*.mjs` (4)
  - nueva `scripts/migrations/006-student-number-format.sql`
- **Formulario:** `scripts/google-form/crear-formulario-tamizaje.gs` y su `README.md`
- **Frontend:** `ScreeningImportView.vue`, una línea de ayuda
- **Documentación:**
  - `docs/plan-sistema-psicologia.md` (secciones 11 y 12)
  - `CLAUDE.md`
  - `specs/patient-records.spec.md` y `backend/Modules/Screenings/specs/screenings.spec.md` (ejemplos)

## Decisiones (aprobadas)

| # | Pregunta | Recomendación |
| --- | --- | --- |
| M-1 | Esquema de las matrículas demo nuevas | `{letra}{año de ingreso}999{nnn}`, como en la tabla: realista, se ve ficticio y conserva el número de cada alumno. Todas de 8 dígitos; los 9 dígitos se prueban en los scripts. |
| M-2 | `GET /api/people?studentNumber=` es del módulo de la plantilla. ¿Se aplica la regla? ¿Con qué respuesta? | Sí, porque recibe una matrícula. Responde **404** (inexistente) con matrícula inválida, para no cambiar su contrato (hoy da 400 solo si faltan parámetros). Cambio mínimo, solo en `PeopleController`, y se anota en `specs/people.spec.md`. |
| M-3 | Los 3 alumnos del seed son de Sistemas Computacionales (ISC) | **Corregida por el usuario:** ISC no existe en el campus. Los alumnos pasan a Informática con `I` + mismos dígitos, en el seed y en la 006; la fila ISC se borra si nada la referencia. |
| M-4 | Cambiar también el correo de los alumnos demo | Sí, `{matrícula}@demo-tamizaje.invalid`, en la base (006) y en los CSV, para que no queden correos con la matrícula vieja. |
| M-5 | ¿`CHECK` de formato en PostgreSQL? | No, para tener una sola fuente de verdad (C#). La base conserva su `CHECK` de mayúsculas y sin espacios. |
| M-6 | Validación en el Google Form | Sí, con un patrón que acepte minúsculas y espacios alrededor (el backend normaliza), para avisar al alumno antes de enviar. |
| M-7 | Espacios en medio (`I 21500123`) | Inválida, sin quitarlos. Tu regla solo pide quitar los del inicio y del final. |
| M-8 | Esquema de los scripts de prueba | `{letra}99{corrida de 4 dígitos}{nn}`. La limpieza solo borra su corrida. |

## Resultados (27/nov/2026)

- **Migración 006 en la base actual** (respaldo previo `C:\Users\Jjav2\tecnm-backups\tecnm_identity_antes_de_006_20261127_232322.sql`):
  - 17 matrículas cambiadas (14 demo y 3 del seed), título de Alex actualizado y carrera ISC borrada.
  - "Todas las matrículas de la base cumplen la regla".
  - Antes se probó dos veces sobre una copia de la base en un contenedor desechable: la segunda corrida no cambió nada.
- **Base nueva** (`database.sql` + seed en un contenedor desechable): 3 alumnos `I…` en `IINF`, 6 carreras y 12 citas del seed.
- **Pruebas:**
  - `assessments-cases` 61 OK.
  - `screenings-cases` 85 OK: los 65 anteriores más M1–M13, M14a–c y K6.
  - `classification-cases` 46 OK.
  - `patient-records-cases` 14 OK.
  - Las limpiezas dejan la base igual.
- **Demo de punta a punta:**
  - `preparar-demo.sh` → la vista previa del CSV en vivo da 3 nuevas, 3 alumnos nuevos y 1 alerta (E25999103) → confirmar HTTP 201.
  - Una segunda corrida de `preparar-demo.sh` borra a los 3 alumnos del ensayo y el nuevo CSV vuelve a dar 3 nuevas.
  - `tamizaje-demo.csv` da 13 "Ya importada" y `tamizaje-demo-incompletos.csv` da 2.
- **Frontend:** línea de ayuda en "Importar respuestas" revisada en claro, oscuro, 375 y 1280 px, sin desborde ni errores.

## Cambios en archivos de la plantilla del docente

| Archivo | Cambio |
| --- | --- |
| `seed-development.sql` | Ya no crea la carrera `ISC`. Alumnos `M20260001`, `M20240006`, `M20220002` → `I20260001`, `I20240006`, `I20220002`, en Ingeniería Informática (`IINF`, tomada de `database.sql` por su código) con plan `IINF-2010-220`. Título de Alex Moreno: "Ingeniería en Sistemas Computacionales" → "Ingeniería Informática". |
| `database.sql` | Solo el comentario de carreras ("ISC already exists…" → el campus no tiene ISC). |
| `backend/Modules/People/PeopleController.cs` | `GET /api/people?studentNumber=` normaliza con `StudentNumbers` y responde 404 si la matrícula no cumple el formato, sin consultar la base. El contrato no cambia. |
| `scripts/check-identity.py` | Matrículas de prueba `M2026…`/`M2022…` → `I…`. |
| `README.md`, `docs/identity-model.md` | Ejemplo `M20260001` → `I20260001`. |
| `specs/people.spec.md` | Nota de la regla de matrícula en la consulta. |
