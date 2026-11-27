# Clasificación de alumnos en grupos de atención A, B, C y D (Fase 4)

> Estado: **aprobada el 27/nov/2026** con las respuestas de la sección "Decisiones". Donde una regla viene de una decisión, se indica con **(D-n)**. Las reglas D-3 a D-9 son **provisionales**, pendientes de validar por el departamento (plan, sección 11). Etapa 2 (backend y pruebas): **terminada**, `node scripts/smoke/classification-cases.mjs` 46 OK (G1–G38, F1–F5, S1–S3); desempate por mayor riesgo desde el 27/nov/2026. Etapa 3 (pantallas): **terminada** (lista con grupo, filtro y orden en la URL; detalle con el "por qué"; naranja del grupo C solo en el módulo con `color-mix()`, contraste ≥ 6.3:1 en claro y oscuro).

## Contexto

El plan (sección 6.6) asigna a cada alumno un **grupo de atención** A, B, C o D a partir de los resultados de los instrumentos. El plan trae un código de ejemplo (`AssignGroup`) y una tabla ("Mapa de grupos"). **Se contradicen**, y manda la tabla:

| Situación | Código de ejemplo | Tabla (manda) |
| --- | --- | --- |
| Nivel grave (GAD-7 Grave, PHQ-9A Depresión grave, etc.) | C | **D** |
| Nivel moderado o positivo (GAD-7 Moderada, ASQ-A Positivo, etc.) | B | **C** |
| Nivel leve | B | B |
| Alerta crítica | D | D |

Mapa de grupos del plan (sin cambios):

| Grupo | Nivel de riesgo | Criterio | Acción |
|---|---|---|---|
| **A** | Sin riesgo | Todos los instrumentos en nivel mínimo/bajo | Psicoeducación y fortalecimiento |
| **B** | Riesgo leve | Al menos un instrumento en nivel leve | Vigilancia clínica, preconsulta |
| **C** | Riesgo moderado | Al menos un instrumento en nivel moderado/positivo | Valoración profesional, posible derivación |
| **D** | Riesgo grave | Alerta crítica activa o nivel grave en algún instrumento | Protocolo institucional + derivación urgente |

El grupo es un resultado de **tamizaje**: orienta qué atención ofrecer primero y **no es un diagnóstico**. En pantalla se dice "grupo de atención" y "nivel de riesgo", nunca "diagnóstico" ni "padece".

## Alcance

- Calcular el grupo de cada alumno con su **respuesta más reciente en cada instrumento**, y actualizarlo solo cuando llegan respuestas nuevas, sin recalcular a mano.
- Columna "Grupo" (color **y** texto) en la lista de Tamizajes, filtro y orden por grupo.
- En el detalle del alumno, el grupo con la **explicación** de por qué quedó en él.
- Solo rol `Psychologist` con ficha vigente.

Fuera de alcance: cambiar niveles, puntajes o cortes de los instrumentos (Fase 3); seguimiento, cierre de alertas y expediente (Fase 5); reportes de distribución de grupos (Fase 5).

## Cómo se calcula: al leer, sin guardar (decisión D-1)

**Recomendación: calcular al leer.** Ningún grupo se guarda; cada vez que se consulta la lista o el detalle, el servidor toma las aplicaciones vigentes y aplica las reglas. Así:
- El grupo **siempre** coincide con los datos: una importación o una aplicación nueva lo cambia en ese momento, sin pasos extra ni riesgo de que quede desfasado.
- Las reglas viven en **un solo lugar** del backend (`GroupClassifier`, función pura que devuelve el grupo y la explicación), fácil de probar con la tabla de casos.
- El "historial del grupo" se puede reconstruir después, porque todas las aplicaciones (con su fecha) ya se guardan y no se borran.

La alternativa del plan (tabla `student_classifications` y `POST /api/students/{id}/classify`) guarda una foto del grupo con historial. Da auditoría ("qué grupo tenía el 3 de noviembre"), pero obliga a recalcular en cada importación y en cada aplicación manual, y un recálculo olvidado deja el grupo mal. Si el departamento necesita esa auditoría, se agrega en la Fase 5 como **bitácora** de cambios de grupo, sin que la bitácora decida el grupo.

## Qué aplicaciones cuentan

1. **Fuentes** (D-2): las aplicaciones que el psicólogo **puede ver** según la regla vigente de la Fase 3B: todas las **importadas** (tamizajes) y las **manuales** que él mismo aplicó en consulta. Las manuales de otro psicólogo no cuentan para lo que él ve.
   - **Consecuencia:** dos psicólogos pueden ver **grupos distintos** para el mismo alumno si uno de ellos le aplicó un instrumento en consulta. Por eso el detalle muestra la **fuente** de cada resultado ("tamizaje" o "aplicado en consulta").
2. **La más reciente por instrumento:** para cada alumno y cada instrumento se toma la aplicación visible con `applied_at` más reciente (en importadas, `applied_at` = marca temporal del formulario). **En empate de fecha, cuenta la de mayor riesgo** (la que lleva al grupo más alto; una aplicación con alerta crítica cuenta como la más alta; en ASSIST-A, a igual grupo, la de nivel más alto). Si también empatan en riesgo, la de `id` mayor, solo para que el resultado sea siempre el mismo. Así un empate nunca esconde el resultado más preocupante. Puede venir de respuestas distintas: por ejemplo, GAD-7 de noviembre y CRIES-8 de febrero.
3. **Alertas críticas del historial:** además, cualquier aplicación visible con `critical_flag` (PHQ-9A ítem 9 ≠ 0, ASQ-A pregunta 5 = Sí), **aunque no sea la más reciente**, lleva a D (regla 1). Mientras no exista el cierre de alertas (Fase 5), toda alerta registrada se considera activa (D-3).

## Reglas (en este orden; gana el grupo más alto)

**Regla 1. Alerta crítica → D.** Si alguna aplicación visible del alumno, la más reciente o una anterior, tiene alerta crítica, el grupo es **D**. Aplica aunque el puntaje total sea bajo (por ejemplo, PHQ-9A total 1 con ítem 9 = 1).

**Regla 2. Nivel por instrumento → grupo.** Con la aplicación más reciente de cada instrumento:

| Instrumento | Nivel (texto exacto del servidor) | Grupo | Fuente de la regla |
| --- | --- | --- | --- |
| GAD-7 | Mínima (0–4) | A | Tabla: mínimo |
| | Leve (5–9) | B | Tabla: leve |
| | Moderada (10–14) | C | Tabla: moderado |
| | Grave (15–21) | D | Tabla: grave |
| PHQ-9A | Sin depresión o mínima (0–4) | A | Tabla: mínimo |
| | Depresión leve (5–9) | B | Tabla: leve |
| | Depresión moderada (10–14) | C | Tabla: moderado |
| | Depresión moderadamente grave (15–19) | **D** (D-4) | Ambiguo: "moderadamente grave" |
| | Depresión grave (20–27) | D | Tabla: grave |
| CRIES-8 | Sin indicios clínicos de TEPT (0–16) | A | Tabla: mínimo |
| | Alto riesgo de Estrés Postraumático (≥ 17) | **C** (D-5) | Ambiguo: la escala solo tiene 2 niveles |
| ASQ-A | Negativo | A | Tabla: mínimo |
| | Positivo (alguna de P1–P4 = Sí, P5 = No) | C | Tabla: "positivo" → C |
| | RiesgoInmediato (P5 = Sí) | D | Alerta crítica (regla 1) |
| ASSIST-A, **por sustancia** | Sin uso reportado | A | Tabla: mínimo/bajo |
| | Bajo (Alcohol 0–10; otras 0–3) | A | Tabla: "bajo" → A |
| | Moderado (Alcohol 11–26; otras 4–26) | C | Tabla: moderado |
| | Alto (≥ 27) | **D** (D-6) | Ambiguo: "alto" vs. "grave" |

- **ASSIST-A por sustancia:** cada sustancia se evalúa por separado con su nivel guardado en `computed_scores`; el grupo de ASSIST-A es el de la **sustancia más alta**. La explicación nombra la sustancia (por ejemplo, "ASSIST-A · Alcohol: Moderado (puntaje 15) → C"). Equivale a usar el nivel general, que ya es el más alto (decisión 4 de la Fase 3), pero se guarda la sustancia para la explicación.
- Tabaco cuenta igual que las demás sustancias: con 4 puntos ya es Moderado y lleva a C (D-7).

**Regla 3. Grupo final = el más alto** de la regla 1 y de todos los instrumentos de la regla 2 (D > C > B > A).

**Regla 4. Instrumentos sin responder** (D-8):
- **CRIES-8 es opcional** por diseño (solo si el alumno vivió un evento traumático): si nunca se respondió, no falta; simplemente no participa.
- **GAD-7, PHQ-9A, ASQ-A y ASSIST-A** son la batería base. Si falta alguno (nunca se ha registrado una aplicación válida de él):
  - si con los que sí hay el grupo sale **B, C o D**, se muestra ese grupo, marcado **"Incompleto"** con la lista de los que faltan. Un instrumento faltante solo podría subir el grupo, nunca bajarlo;
  - si saldría **A**, **no se asigna grupo**: se muestra "Sin grupo · tamizaje incompleto (faltan …)", porque no se puede afirmar "sin riesgo" sin la batería completa.
- Sin ninguna aplicación visible: "Sin grupo".

**Regla 5. Vigencia** (D-9): no hay caducidad. Un resultado viejo cuenta hasta que llegue uno más reciente del mismo instrumento. La explicación siempre muestra la fecha de cada resultado, para que el psicólogo vea si es antiguo.

## Explicación del grupo (detalle del alumno)

Lista ordenada de lo que decidió el grupo, con fecha y origen ("tamizaje" o "aplicado en consulta"), en lenguaje de tamizaje. Ejemplo:

```
Grupo de atención D · Riesgo grave
Acción sugerida (plan): Protocolo institucional + derivación urgente.

Por qué:
• Alerta crítica en el historial: PHQ-9A ítem 9 respondido "Varios días" (tamizaje del 05/11/2026). → D
• GAD-7: Moderada, puntaje 12 (tamizaje del 20/11/2026). → C
• PHQ-9A: Depresión leve, puntaje 6 (tamizaje del 20/11/2026). → B
• ASQ-A: Negativo (tamizaje del 20/11/2026). → A
• ASSIST-A: sustancia más alta Alcohol, Bajo, puntaje 4 (tamizaje del 20/11/2026). → A
• CRIES-8: sin responder (opcional).

Resultado de tamizaje: orienta la atención y no constituye un diagnóstico.
```

Cada punto enlaza a la aplicación (pantalla de resultado de la Fase 3). Los puntos que determinan el grupo final van primero y marcados.

## API (solo `Psychologist` con ficha vigente)

Se extienden los endpoints de Tamizajes (Fase 3B) en lugar de crear `/api/students/...`, porque el grupo se muestra en esa lista (D-10):

### `GET /api/screenings/students` (cambios)
- Cada elemento agrega `group`: `{ code: "A" | "B" | "C" | "D" | null, incomplete: bool, missing: [instrumentCode] }`.
- Filtro nuevo `group`: `A`, `B`, `C`, `D` o `none` (sin grupo). Varios separados por coma (`group=C,D`).
- Orden nuevo `sort=group`: D, C, B, A, sin grupo; dentro de cada grupo, lo más reciente primero.
- `400` si `group` trae un valor desconocido.

### `GET /api/screenings/students/{studentId}` (cambios)
Agrega `classification`:
```
{
  group: "A" | "B" | "C" | "D" | null,
  label: "Riesgo grave",                    // de la tabla
  suggestedAction: "Protocolo institucional + derivación urgente",
  incomplete: bool, missing: ["ASQA"],
  reasons: [ {
    kind: "CriticalAlert" | "InstrumentLevel" | "NotAnswered",
    instrumentCode, substance,             // substance solo en ASSIST-A
    riskLevel, totalScore, appliedAt, source: "Import" | "Manual",
    assessmentId, group,                   // grupo al que lleva este punto
    decisive: bool,                        // este punto determina el grupo final
    text                                   // frase lista para mostrar, en es-MX
  } ]
}
```

### Seguridad
- `401` sin sesión, `403` con otro rol, `404` si el psicólogo no tiene ficha vigente (mismas reglas que Tamizajes).
- Solo se usan aplicaciones que el psicólogo puede ver (D-2); la explicación nunca menciona aplicaciones que no puede ver.
- Nada se guarda: los endpoints son de lectura.

## Pantallas

### Lista de Tamizajes (`/screenings`)
- Columna/etiqueta **"Grupo"** con color **y** texto: "Grupo A · Sin riesgo detectado en el tamizaje", "Grupo B · Riesgo leve", "Grupo C · Riesgo moderado", "Grupo D · Riesgo grave" (D-11). Si es incompleto, se agrega "· incompleto". Sin grupo: "Sin grupo".
- Colores del plan: A verde (`success`), B amarillo (`warning`), C naranja, D rojo (`danger`). El naranja se define **solo dentro del módulo** (D-12), derivado de los tokens existentes con `color-mix()` entre `warning` y `danger`, sin hexadecimales y sin tocar componentes compartidos ni tokens globales. Se verifica el contraste del texto en claro y oscuro (mínimo 4.5:1); si no alcanza, se consulta antes de seguir.
- Filtro "Grupo de atención" (casillas A, B, C, D, Sin grupo) en `ScreeningFilters`, guardado en la URL como los demás filtros.
- Orden "Por grupo (D primero)".
- En 375 px, el grupo va debajo del nombre, como las demás etiquetas.

### Detalle del alumno (`/screenings/students/:id`)
- Tarjeta "Grupo de atención" arriba, debajo de las alertas críticas: grupo con color y texto, acción sugerida y la explicación de la sección anterior. Cada punto muestra su **fuente** ("Tamizaje" o "Aplicado en consulta") y su fecha.
- Nota visible: "El grupo se calcula con los tamizajes y con lo que tú aplicaste en consulta; otro psicólogo puede ver un grupo distinto si aplicó otros instrumentos."
- Leyenda fija: "Resultado de tamizaje: orienta la atención y no constituye un diagnóstico." (reutiliza `ScreeningNotice`).
- Modo claro, oscuro y 375 px, como el resto del módulo.

## Casos de prueba (grupo esperado con las recomendaciones)

Salvo que se diga otra cosa, el alumno tiene las cuatro base respondidas en nivel bajo (GAD-7 Mínima, PHQ-9A Sin depresión o mínima, ASQ-A Negativo, ASSIST-A Sin uso reportado), sin CRIES-8 y sin alertas, y solo se cambia lo indicado.

| # | Situación | Grupo esperado |
| --- | --- | --- |
| G1 | Todo en el nivel más bajo | **A** |
| G2 | GAD-7 = 4 (Mínima, límite) | **A** |
| G3 | GAD-7 = 5 (Leve, límite) | **B** |
| G4 | GAD-7 = 9 (Leve) | **B** |
| G5 | GAD-7 = 10 (Moderada, límite) | **C** |
| G6 | GAD-7 = 14 (Moderada) | **C** |
| G7 | GAD-7 = 15 (Grave, límite) | **D** |
| G8 | PHQ-9A = 4, ítem 9 = 0 | **A** |
| G9 | PHQ-9A = 5 (Depresión leve) | **B** |
| G10 | PHQ-9A = 10 (Depresión moderada) | **C** |
| G11 | PHQ-9A = 15 (moderadamente grave, límite) | **D** (D-4; con la otra opción, C) |
| G12 | PHQ-9A = 20 (Depresión grave) | **D** |
| G13 | PHQ-9A = 1 solo por el ítem 9 = 1 (alerta crítica, total "mínima") | **D** |
| G14 | CRIES-8 = 16 (límite, sin indicios) | **A** |
| G15 | CRIES-8 = 17 (Alto riesgo, límite) | **C** (D-5; con la otra opción, D) |
| G16 | ASQ-A P1 = Sí (Positivo) | **C** |
| G17 | ASQ-A P5 = Sí (Riesgo inmediato, alerta) | **D** |
| G18 | ASSIST-A Tabaco = 3 (Bajo, límite) | **A** |
| G19 | ASSIST-A Tabaco = 4 (Moderado, límite) | **C** (D-7) |
| G20 | ASSIST-A Alcohol = 10 (Bajo, límite) | **A** |
| G21 | ASSIST-A Alcohol = 11 (Moderado, límite) | **C** |
| G22 | ASSIST-A Alcohol = 26 (Moderado, límite) | **C** |
| G23 | ASSIST-A Cannabis = 27 (Alto, límite) | **D** (D-6; con la otra opción, C) |
| G24 | ASSIST-A: Tabaco Bajo y Alcohol Moderado | **C** (manda la sustancia más alta; la explicación nombra Alcohol) |
| G25 | GAD-7 Leve + PHQ-9A Depresión moderada | **C** (gana el más alto) |
| G26 | GAD-7 Grave + ASQ-A Positivo | **D** |
| G27 | Tamizaje de octubre con GAD-7 Grave; tamizaje de noviembre con GAD-7 Mínima | **A** (cuenta el más reciente) |
| G28 | Tamizaje de octubre con PHQ-9A ítem 9 = 1 (alerta); noviembre todo bajo | **D** (alerta en el historial) |
| G29 | CRIES-8 = 20 en febrero; tamizajes posteriores sin CRIES-8 | **C** (el último CRIES-8 sigue contando; D-5, D-9) |
| G30 | Febrero: CRIES-8 = 20; noviembre: CRIES-8 = 5 | **A** (el más reciente es "sin indicios") |
| G31 | GAD-7 Mínima en el tamizaje de noviembre; GAD-7 Moderada aplicado en consulta por mí en diciembre | **C** (la manual es más reciente y la veo) |
| G32 | Igual que G31, pero la aplicó **otro** psicólogo | **A** para mí (no la veo; D-2) |
| G33 | Alerta crítica en una aplicación manual de otro psicólogo | No cuenta para mí (D-2, D-3) |
| G34 | Solo GAD-7 y PHQ-9A en Mínima (faltan ASQ-A y ASSIST-A) | **Sin grupo · incompleto** (faltan ASQ-A, ASSIST-A) (D-8) |
| G35 | Solo GAD-7 Moderada (faltan tres) | **C · incompleto** (D-8) |
| G36 | Las cuatro base en lo más bajo y CRIES-8 nunca respondido | **A** (CRIES-8 es opcional) |
| G37 | Un tamizaje con PHQ-9A rechazado por error (no guardado) y sin otro PHQ-9A | Sin PHQ-9A → regla 4 (incompleto) |
| G38 | Empate de fecha entre GAD-7 del tamizaje (Mínima) y GAD-7 en consulta (Moderada) | **C**: cuenta la de mayor riesgo, sin importar el `id` |

Pruebas de API además de los grupos:
- **S1–S3:** `401` sin sesión, `403` alumno y admin, `404` psicólogo sin ficha vigente.
- **F1:** `group=D` devuelve solo D; `group=C,D` ambos; `group=none` sin grupo; `group=X` → `400`.
- **F2:** `sort=group` ordena D, C, B, A, sin grupo; dentro, lo más reciente primero.
- **F3:** importar un tamizaje nuevo cambia el grupo en la siguiente consulta, sin ninguna otra acción.
- **F4:** la explicación nunca contiene "diagnóstico" ni "padece", salvo en la leyenda "no constituye un diagnóstico".
- Fase 3 (61 OK) y Tamizajes (65 OK) siguen pasando.

## Decisiones (aprobadas el 27/nov/2026)

Respuestas: D-1 calcular al consultar; D-2 como se propone, con la fuente visible y la nota de grupos distintos; D-3 toda alerta sigue activa, mostrando su fecha; D-4 D; D-5 C; D-6 D; D-7 como la tabla; D-8 como se propone; D-9 no caduca; D-10 como se propone (plan actualizado); D-11 "Sin riesgo detectado en el tamizaje"; D-12 naranja solo en el módulo con `color-mix()`. **D-3 a D-9 son reglas provisionales** pendientes de validar por el departamento.

Texto original de las decisiones:

1. **D-1. Calcular al leer o guardar con historial.** Recomendado: **al leer** (vista o consulta + `GroupClassifier`), sin tabla. Bitácora de cambios de grupo, si se necesita, en la Fase 5.
2. **D-2. Qué aplicaciones cuentan.** Recomendado: **las que ve el psicólogo**: importadas + manuales propias. El grupo puede ser distinto entre dos psicólogos si uno aplicó algo en consulta. Alternativas: (a) solo importadas (igual para todos, más simple, pero una alerta crítica registrada en consulta no movería al alumno a D); (b) todas, incluidas las manuales de otros (igual para todos, pero rompe la regla de la Fase 3 de que las manuales son solo de quien las aplicó).
3. **D-3. Cuándo deja de estar activa una alerta crítica.** Hoy no existe un cierre (en la Fase 3 se decidió no tener "Registrar acciones tomadas"). Recomendado: en la Fase 4, **toda alerta registrada es activa** y deja al alumno en D; el cierre (quién, cuándo, con qué nota) se define con el departamento para la Fase 5. Consecuencia: un alumno con una alerta antigua queda en D indefinidamente.
4. **D-4. PHQ-9A "Depresión moderadamente grave" (15–19).** La tabla no lo nombra. Recomendado: **D** (su nombre incluye "grave"; el código de ejemplo también lo trataba como grave). Alternativa: C.
5. **D-5. CRIES-8 "Alto riesgo de Estrés Postraumático" (≥ 17).** La escala solo tiene "sin indicios" y "alto riesgo". Recomendado: **C** (es un tamizaje positivo que pide valoración profesional, como ASQ-A Positivo). Alternativa: D (el código de ejemplo lo trataba como grave).
6. **D-6. ASSIST-A "Alto" (≥ 27).** Recomendado: **D** (es el nivel más alto de la escala; el código de ejemplo lo trataba como grave). Alternativa: C.
7. **D-7. Tabaco en ASSIST-A.** Con la tabla, fumar ocasionalmente (4 puntos) ya lleva a C. Recomendado: **dejarlo como la tabla** y anotar la pregunta para el departamento en la sección 11 del plan.
8. **D-8. Instrumentos sin responder.** Recomendado: CRIES-8 opcional; si falta uno de los cuatro base, se muestra B/C/D marcado "incompleto", y nunca A ("Sin grupo · tamizaje incompleto"). Alternativas: (a) calcular con lo que haya, sin marca; (b) no asignar grupo hasta tener los cuatro.
9. **D-9. Vigencia de resultados.** Recomendado: **sin caducidad** en la Fase 4, con la fecha visible en la explicación; preguntar al departamento si un resultado deja de contar después de cierto tiempo (por ejemplo, un semestre).
10. **D-10. Dónde viven los endpoints.** Recomendado: extender `GET /api/screenings/students` y su detalle, en lugar de `POST /api/students/{id}/classify` y `GET /api/students/{id}/classification` del plan (con el cálculo al leer, no hace falta un `POST`). Consecuencia: en la Fase 4, un alumno con aplicaciones solo manuales (sin tamizaje) no aparece en la lista; su grupo se verá en el expediente de la Fase 5.
11. **D-11. Textos de los grupos.** Aprobado: "Sin riesgo detectado en el tamizaje" para A. (Propuesta original: "Sin riesgo **detectado**" para A) (un tamizaje no puede afirmar "sin riesgo"); B, C y D como en la tabla. La acción sugerida se muestra tal como está en la tabla del plan.
12. **D-12. Color naranja para C.** `DESIGN.md` no tiene un token naranja y no se pueden escribir colores a mano. Recomendado: **agregar tokens `--color-orange-*`** (claro y oscuro) en `global.css` y el tono `orange` en `UiBadge`, revisando contraste. Toca componentes compartidos, por eso necesita tu autorización. Alternativa sin tocar lo compartido: C con `warning` y B con `info`, apartándose de los colores del plan (el texto "Grupo C" siempre distingue).
