# Plan de Desarrollo — Sistema del Departamento de Psicología
**TecNM Campus Monclova · Proyecto Final Escolar · v2.0**

> Actualizado el 27/oct/2026 con los formatos reales del departamento de psicología.

---

## 1. Qué nos da el repositorio base

El repo del docente (`TecNM_Project_Template-contrib`) ya trae **todo el esqueleto** que necesitamos. No empezamos de cero; agregamos módulos nuevos encima de lo existente.

### Lo que ya existe y usaremos directamente

| Componente | Qué hace | Cómo lo usamos |
|---|---|---|
| **Auth completo** (login/logout/me) | JWT en cookie HttpOnly, PostgreSQL | El psicólogo inicia sesión con sus credenciales |
| **Tabla `people`** | Datos personales de cualquier persona | Los alumnos y psicólogos ya son "personas" en la BD |
| **Tabla `students`** | Matrícula, carrera, estatus del alumno | Para buscar alumnos en el sistema |
| **Tabla `employees`** | Empleados con número, departamento, puesto | Los psicólogos son empleados del dpto. de psicología |
| **Tabla `departments`** | Departamentos del campus | El departamento de Psicología ya puede registrarse aquí |
| **Tabla `users`** | Cuentas con rol (`Admin` / `User`) | Extendemos para incluir rol `Psychologist` |
| **Componentes UI (Vue)** | Botones, tablas, tarjetas, sidebar, etc. | Los usamos en todas las pantallas nuevas |
| **Arquitectura Vertical Slice** | Módulos independientes Backend + Frontend | Cada funcionalidad nueva va en su propio módulo |
| **Docker Compose** | Tres contenedores: BD, API, Frontend | Lo usamos tal cual para desarrollo |

### Stack tecnológico (heredado + nuestro)

```
Backend  → C# / .NET 10 · ASP.NET Core Web API · EF Core · PostgreSQL
Frontend → Vue 3 · TypeScript · Vite · Vue Router
Deploy   → Docker Compose (3 contenedores)
Auth     → JWT en cookies HttpOnly (ya implementado)
```

---

## 2. Flujo del programa — SOMOS Universidades

El departamento sigue el proceso del **programa SOMOS Universidades**, que define el flujo completo de atención. Nuestro sistema debe soportar cada uno de estos pasos:

```
┌──────────────────────────────────────────────────────────┐
│  FLUJO COMPLETO DEL PROCESO DE ATENCIÓN PSICOLÓGICA      │
│                                                          │
│  1. IDENTIFICACIÓN DEL ALUMNO                            │
│     └─ Registro de datos básicos (matrícula, carrera,    │
│         semestre, correo, teléfono, fecha de detección)  │
│                  ↓                                       │
│  2. ENCUESTA SOCIOEMOCIONAL INICIAL (→ CLASIFICACIÓN)    │
│     └─ Aplica los 5 instrumentos clínicos                │
│     └─ Sistema calcula puntajes y asigna GRUPO A/B/C/D   │
│                  ↓                                       │
│  3. ESTATUS ACADÉMICO                                    │
│     └─ Activo / Baja temporal / Baja definitiva          │
│                  ↓                                       │
│  4. CONTACTO INICIAL                                     │
│     └─ Fecha, medio, resultado (mínimo 3 intentos)       │
│                  ↓                                       │
│  5. VALORACIÓN                                           │
│     └─ Consentimiento informado (digital)                │
│     └─ Aplicación de instrumentos estandarizados         │
│                  ↓                                       │
│  6. CLASIFICACIÓN DE RIESGO                              │
│     └─ Leve / Moderado / Grave                           │
│     └─ Alertas automáticas en casos graves               │
│                  ↓                                       │
│  7. TIPO DE ATENCIÓN                                     │
│     └─ Individual / Grupal / Colectiva                   │
│     └─ Regulación emocional / Hábitos / Habilidades      │
│                  ↓                                       │
│  8. SEGUIMIENTO (Preconsultas + Sesiones)                │
│     └─ Preconsulta 1: motivo, factores                   │
│     └─ Preconsulta 2: objetivos, plan de trabajo         │
│     └─ Sesiones: tema, técnicas, avances                 │
│                  ↓                                       │
│  9. DERIVACIÓN (si aplica)                               │
│     └─ Psiquiatría / Psicoterapia / IMSS / Externo       │
│                  ↓                                       │
│  10. CIERRE DEL CASO                                     │
│      └─ Motivo de cierre + resultado final               │
└──────────────────────────────────────────────────────────┘
```

---

## 3. Instrumentos clínicos que implementaremos

Estos son los **5 formatos reales** que el departamento de psicología proporcionó. El sistema los implementará digitalmente con cálculo automático de puntajes.

---

### 3.1 GAD-7 — Escala de Ansiedad Generalizada

**Nombre completo:** Generalized Anxiety Disorder 7  
**Población:** Adolescentes ≥12 años y adultos  
**Periodo:** Últimas 2 semanas  
**Escala de respuesta:** 0 = Nunca · 1 = Varios días · 2 = Más de la mitad de los días · 3 = Casi todos los días

| # | Pregunta |
|---|---|
| 1 | Sentirse nervioso(a), ansioso(a) o con los nervios de punta |
| 2 | No poder dejar de preocuparse o no poder controlar la preocupación |
| 3 | Preocuparse demasiado por diferentes cosas |
| 4 | Dificultad para relajarse |
| 5 | Estar tan inquieto(a) que es difícil quedarse quieto(a) |
| 6 | Molestarse o irritarse fácilmente |
| 7 | Sentir miedo como si algo terrible fuera a pasar |

**Puntuación:** Suma de los 7 reactivos · Rango: 0–21

| Puntaje | Nivel | Interpretación |
|---|---|---|
| 0–4 | Mínima | Sin ansiedad clínicamente significativa |
| 5–9 | Leve | Vigilancia clínica / psicoeducación |
| 10–14 | Moderada | Probable trastorno de ansiedad |
| ≥15 | Grave | Alta probabilidad de trastorno de ansiedad |

**Punto de corte:** ≥10  
**Pregunta funcional adicional:** ¿Qué tan difícil ha sido realizar tus actividades? (Nada / Algo / Muy / Extremadamente)

---

### 3.2 PHQ-9A — Cuestionario de Salud del Paciente para Adolescentes

**Nombre completo:** Patient Health Questionnaire – Adolescents  
**Población:** Adolescentes  
**Periodo:** Últimas 2 semanas  
**Escala de respuesta:** 0 = Nunca · 1 = Varios días · 2 = Más de la mitad de los días · 3 = Casi todos los días

| # | Pregunta | ⚠️ |
|---|---|---|
| 1 | Poco interés o placer en hacer las cosas | |
| 2 | Sentirte triste, deprimido/a, irritable o sin esperanza | |
| 3 | Dificultad para dormir o dormir demasiado | |
| 4 | Poco apetito o comer en exceso | |
| 5 | Sentirte cansado/a o con poca energía | |
| 6 | Sentirte mal contigo mismo/a — sentir que eres un fracaso o que has decepcionado a tu familia | |
| 7 | Dificultad para concentrarte (en la escuela, tareas, lectura) | |
| 8 | Moverte o hablar tan lento que otros lo notan, o estar muy inquieto/a | |
| 9 | Pensamientos de que sería mejor estar muerto/a o de hacerte daño | 🚨 CRÍTICO |

**Puntuación:** Suma de los 9 reactivos · Rango: 0–27

| Puntaje | Interpretación |
|---|---|
| 0–4 | Sin depresión o mínima |
| 5–9 | Depresión leve |
| 10–14 | Depresión moderada |
| 15–19 | Depresión moderadamente grave |
| 20–27 | Depresión grave |

**⚠️ ALERTA CRÍTICA:** Cualquier respuesta distinta de "Nunca" en el **ítem 9** requiere evaluación inmediata, exploración de riesgo suicida y acciones de protección. El sistema debe generar una alerta visible al psicólogo.

---

### 3.3 CRIES-8 — Escala de Impacto de Eventos Revisada para Niños

**Nombre completo:** Children's Revised Impact of Event Scale  
**Población:** Niñas, niños y adolescentes  
**Periodo:** Últimos 7 días (después de un evento traumático)  
**Escala de respuesta:** 0 = Nunca · 1 = Rara vez · 3 = A veces · 5 = Muchas veces  
*(Nota: los valores son 0, 1, 3, 5 — no son consecutivos)*

| # | Pregunta | Subescala |
|---|---|---|
| 1 | Pensé en lo ocurrido aunque no quisiera | Intrusión |
| 2 | Traté de no pensar en lo ocurrido | Evitación |
| 3 | Me vinieron imágenes o recuerdos sin querer | Intrusión |
| 4 | Me alejé de cosas que me recuerdan lo ocurrido | Evitación |
| 5 | Tuve sueños o pesadillas sobre lo ocurrido | Intrusión |
| 6 | Intenté borrar lo ocurrido de mi mente | Evitación |
| 7 | Me sentí mal cuando algo me recordó lo ocurrido | Intrusión |
| 8 | Evité hablar de lo ocurrido | Evitación |

**Cálculo:**
- Subescala Intrusión = ítems 1 + 3 + 5 + 7
- Subescala Evitación = ítems 2 + 4 + 6 + 8
- Total = Intrusión + Evitación · Rango: 0–40

| Puntaje total | Interpretación |
|---|---|
| 0–16 | Sin indicios clínicos de TEPT |
| ≥17 | Alto riesgo de Estrés Postraumático |

**Punto de corte validado:** 17  
**Campo adicional:** Descripción del evento traumático

---

### 3.4 ASQ-A — Tamizaje de Riesgo Suicida

**Nombre completo:** Ask Suicide-Screening Questions – Adolescents  
**Tiempo:** 1–2 minutos  
**Escala de respuesta:** No (0) · Sí (1)

| # | Pregunta | Tipo |
|---|---|---|
| 1 | En las últimas semanas, ¿has deseado estar muerto(a) o no despertar? | Normal |
| 2 | En las últimas semanas, ¿has sentido que tú o tu familia estarían mejor si no estuvieras vivo(a)? | Normal |
| 3 | En las últimas semanas, ¿has tenido pensamientos sobre hacerte daño o quitarte la vida? | Normal |
| 4 | ¿Alguna vez en tu vida has intentado quitarte la vida? | Normal |
| 5 | En este momento, ¿estás pensando en hacerte daño o en quitarte la vida? | 🚨 RIESGO INMEDIATO |

**Resultado:**
- **ASQ-A Negativo:** Todas las respuestas = No → Nivel Bajo
- **ASQ-A Positivo:** Cualquier "Sí" en preguntas 1–4 → Evaluación clínica el mismo día
- **Riesgo Inmediato:** "Sí" en pregunta 5 → No dejar solo + notificación inmediata + referencia urgente

**🚨 REGLA DE SEGURIDAD:** La pregunta 5 activa protocolo inmediato independientemente del resto. El sistema debe mostrar alerta roja prominente.

---

### 3.5 ASSIST-A — Tamizaje de Consumo de Sustancias

**Nombre completo:** Alcohol, Smoking and Substance Involvement Screening Test – Adolescentes  
**Población:** 12–17 años  
**Periodo:** Vida entera y últimos 3 meses  
**Sustancias:** Tabaco · Alcohol · Cannabis · Cocaína · Anfetaminas/Estimulantes · Inhalantes · Sedantes/Hipnóticos

**Estructura:** 7 preguntas donde cada fila es una sustancia.

| Pregunta | Descripción | Valores posibles |
|---|---|---|
| **P1** | Uso alguna vez en la vida | No (0) · Sí (1) — **NO suma al puntaje** |
| **P2** | Frecuencia de uso (últimos 3 meses) | Nunca (0) · 1–2 veces (2) · Mensual (3) · Semanal (4) · Diario/casi diario (6) |
| **P3** | Deseo intenso o urgencia de consumo | Nunca (0) · 1–2 veces (3) · Mensual (4) · Semanal (5) · Diario/casi diario (6) |
| **P4** | Problemas de salud, escolares, sociales o legales | Nunca (0) · 1–2 veces (4) · Mensual (5) · Semanal (6) · Diario/casi diario (7) |
| **P5** | Incumplimiento de responsabilidades | Nunca (0) · 1–2 veces (5) · Mensual (6) · Semanal (7) · Diario/casi diario (8) |
| **P6** | Preocupación de terceros | No (0) · Sí últimos 3 meses (6) · Sí antes (3) |
| **P7** | Intento fallido de reducir o suspender | No (0) · Sí últimos 3 meses (6) · Sí antes (3) |

> **Nota (26/nov/2026, migración 005):** el catálogo del sistema se alineó con el PDF del departamento (`docs/fuentes-departamento/ASSIST-A.pdf`). Las opciones de P6/P7 llevan coma ("Sí, últimos 3 meses" / "Sí, antes"), y los títulos de P3, P4 y P5 terminan en "(últimos 3 meses)". Este periodo es una inferencia del encabezado del PDF, pendiente de validar (ver sección 11). Valores, puntajes y cortes no cambian.

**Regla:** Si P1 = No para una sustancia → no se aplican P2–P7 para esa sustancia.  
**Puntaje por sustancia** = suma de P2 + P3 + P4 + P5 + P6 + P7 (P1 no suma)

| Sustancia | Bajo | Moderado | Alto |
|---|---|---|---|
| Alcohol | 0–10 | 11–26 | ≥27 |
| Otras sustancias | 0–3 | 4–26 | ≥27 |

---

## 4. Módulos que vamos a construir

```
sistema-psicologia/
├── backend/Modules/
│   ├── Psychologists/        ← Módulo 1: Gestión de psicólogos
│   ├── Appointments/         ← Módulo 2: Agenda y citas
│   ├── Instruments/          ← Módulo 3: Instrumentos clínicos + scoring
│   ├── StudentAssessments/   ← Módulo 4: Aplicación y resultados por alumno
│   └── PatientRecords/       ← Módulo 5: Expediente y reportes
│
└── frontend/src/modules/
    ├── psychologist-dashboard/   ← Dashboard principal
    ├── appointments/             ← Agenda y citas
    ├── instruments/              ← Catálogo de instrumentos
    ├── student-assessments/      ← Aplicar instrumento a alumno
    └── patient-records/          ← Expediente del alumno
```

---

## 5. Tablas nuevas en la base de datos

Estas tablas se agregarán al `database.sql` existente.

### 5.1 `psychologists`
Vincula un empleado al rol de psicólogo.

```sql
CREATE TABLE psychologists (
    person_id       uuid PRIMARY KEY REFERENCES employees(person_id),
    license_number  varchar(30),
    specialty       varchar(160),
    is_active       boolean DEFAULT true
);
```

### 5.2 `appointments`
Citas entre psicólogo y alumno.

```sql
CREATE TABLE appointments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    psychologist_id uuid NOT NULL REFERENCES psychologists(person_id),
    student_id      uuid NOT NULL REFERENCES students(person_id),
    scheduled_at    timestamptz NOT NULL,
    duration_min    int DEFAULT 60,
    reason          text,
    status          varchar(20) DEFAULT 'Scheduled',
    -- Valores: 'Scheduled', 'Completed', 'Cancelled', 'NoShow'
    notes           text,
    created_at      timestamptz DEFAULT CURRENT_TIMESTAMP,
    created_by      varchar(254) NOT NULL
);
```

### 5.3 `clinical_instruments`
Catálogo de los 5 instrumentos clínicos del departamento.

```sql
CREATE TABLE clinical_instruments (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code            varchar(20) NOT NULL UNIQUE,
    -- Valores: 'GAD7', 'PHQ9A', 'CRIES8', 'ASQA', 'ASSISTA'
    name            varchar(160) NOT NULL,
    description     text,
    population      varchar(160),    -- Ej: 'Adolescentes ≥12 años y adultos'
    eval_period     varchar(80),     -- Ej: 'Últimas 2 semanas'
    total_items     int,
    max_score       int,
    instrument_type varchar(20) DEFAULT 'Standard',
    -- Valores: 'Standard' (suma simple), 'Subscale' (CRIES-8), 'Matrix' (ASSIST-A)
    is_active       boolean DEFAULT true
);
```

### 5.4 `instrument_items`
Las preguntas de cada instrumento con su configuración de puntuación.

```sql
CREATE TABLE instrument_items (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    instrument_id   uuid NOT NULL REFERENCES clinical_instruments(id),
    item_number     int NOT NULL,
    question_text   text NOT NULL,
    subscale        varchar(80),
    -- Para CRIES-8: 'Intrusion' o 'Evitacion'
    is_critical_flag boolean DEFAULT false,
    -- TRUE en PHQ-9A ítem 9 y ASQ-A pregunta 5
    response_options jsonb NOT NULL,
    -- Ejemplo GAD-7: [{"value":0,"label":"Nunca"},{"value":1,"label":"Varios días"},...]
    -- Ejemplo CRIES-8: [{"value":0,"label":"Nunca"},{"value":1,"label":"Rara vez"},{"value":3,"label":"A veces"},{"value":5,"label":"Muchas veces"}]
    -- Ejemplo ASQ-A: [{"value":0,"label":"No"},{"value":1,"label":"Sí"}]
    sort_order      int NOT NULL
);
```

### 5.5 `assist_substances`
Las 7 sustancias del instrumento ASSIST-A.

```sql
CREATE TABLE assist_substances (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        varchar(80) NOT NULL,
    -- Tabaco, Alcohol, Cannabis, Cocaína, Anfetaminas/Estimulantes, Inhalantes, Sedantes/Hipnóticos
    sort_order  int NOT NULL
);
```

### 5.6 `student_assessments`
Registro de cada vez que se aplica un instrumento a un alumno. Este es el registro principal de resultados.

```sql
CREATE TABLE student_assessments (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id          uuid NOT NULL REFERENCES students(person_id),
    instrument_id       uuid NOT NULL REFERENCES clinical_instruments(id),
    psychologist_id     uuid NOT NULL REFERENCES psychologists(person_id),
    appointment_id      uuid REFERENCES appointments(id),

    -- Respuestas crudas guardadas en JSON
    raw_answers         jsonb NOT NULL,
    -- Para GAD-7/PHQ-9A/CRIES-8: {"1": 2, "2": 1, "3": 3, ...}
    -- Para ASQ-A: {"1": 0, "2": 1, "3": 0, "4": 0, "5": 0}
    -- Para ASSIST-A: {"Tabaco": {"P1":1,"P2":2,"P3":0,...}, "Alcohol": {...}, ...}

    -- Puntajes calculados por el backend
    computed_scores     jsonb NOT NULL,
    -- Para GAD-7: {"total": 12, "level": "Moderada"}
    -- Para CRIES-8: {"intrusion": 11, "evitacion": 9, "total": 20, "level": "Alto riesgo TEPT"}
    -- Para PHQ-9A: {"total": 8, "level": "Depresión leve", "item9_flag": false}
    -- Para ASQ-A: {"result": "Positivo", "immediate_risk": false}
    -- Para ASSIST-A: {"Tabaco": {"score": 4, "level": "Moderado"}, "Alcohol": {...}, ...}

    total_score         int,
    -- Para ASSIST-A este campo es null; los puntajes van en computed_scores
    risk_level          varchar(20),
    -- 'Minimo', 'Leve', 'Moderado', 'Grave' (o 'Negativo'/'Positivo'/'RiesgoInmediato' para ASQ-A)
    critical_flag       boolean DEFAULT false,
    -- TRUE si PHQ-9A ítem 9 > 0 o ASQ-A pregunta 5 = Sí
    critical_details    text,
    -- Descripción de por qué se activó la alerta crítica
    traumatic_event     text,
    -- Para CRIES-8: descripción del evento traumático

    notes               text,
    applied_at          timestamptz DEFAULT CURRENT_TIMESTAMP,
    created_by          varchar(254) NOT NULL
);
```

### 5.7 `student_classifications`
Clasificación de grupo A/B/C/D del alumno, calculada a partir de los resultados de los instrumentos.

```sql
CREATE TABLE student_classifications (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id          uuid NOT NULL REFERENCES students(person_id),
    psychologist_id     uuid NOT NULL REFERENCES psychologists(person_id),
    group_assigned      char(1) NOT NULL,
    -- 'A' = Sin riesgo, 'B' = Riesgo leve, 'C' = Riesgo moderado, 'D' = Riesgo grave
    assessment_ids      uuid[] NOT NULL,
    -- IDs de los student_assessments que determinaron este grupo
    classification_notes text,
    classified_at       timestamptz DEFAULT CURRENT_TIMESTAMP,
    created_by          varchar(254) NOT NULL
);
```

### 5.8 `patient_follow_ups`
Seguimiento de las sesiones del alumno (preconsultas + sesiones).

```sql
CREATE TABLE patient_follow_ups (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id          uuid NOT NULL REFERENCES students(person_id),
    psychologist_id     uuid NOT NULL REFERENCES psychologists(person_id),
    appointment_id      uuid REFERENCES appointments(id),
    session_number      int NOT NULL,
    session_type        varchar(20) NOT NULL,
    -- 'Preconsulta1', 'Preconsulta2', 'Sesion'
    attended            boolean NOT NULL,
    topic_worked        text,
    techniques_used     text,
    progress_observed   text,
    requires_next_session boolean,
    session_date        timestamptz DEFAULT CURRENT_TIMESTAMP,
    created_by          varchar(254) NOT NULL
);
```

---

## 6. Lógica de scoring automático en el backend C#

Esta es la parte más importante: **lo que el Excel hacía manual, ahora lo hace el backend automáticamente**.

### 6.1 Instrumento: GAD-7

```csharp
// Módulo: Instruments/Services/ScoringService.cs

public AssessmentResult ScoreGad7(Dictionary<int, int> answers)
{
    var total = answers.Values.Sum(); // Suma simple de 7 ítems (0-3 cada uno)
    
    var level = total switch {
        <= 4  => "Mínima",
        <= 9  => "Leve",
        <= 14 => "Moderada",
        _     => "Grave"
    };
    
    return new AssessmentResult {
        TotalScore = total,
        RiskLevel = level,
        ComputedScores = new { total, level },
        CriticalFlag = false
    };
}
```

### 6.2 Instrumento: PHQ-9A

```csharp
public AssessmentResult ScorePhq9A(Dictionary<int, int> answers)
{
    var total = answers.Values.Sum(); // Suma simple de 9 ítems (0-3 cada uno)
    var item9 = answers.GetValueOrDefault(9, 0);
    var criticalFlag = item9 > 0; // ⚠️ Alerta crítica si ítem 9 ≠ 0
    
    var level = total switch {
        <= 4  => "Sin depresión o mínima",
        <= 9  => "Depresión leve",
        <= 14 => "Depresión moderada",
        <= 19 => "Depresión moderadamente grave",
        _     => "Depresión grave"
    };
    
    return new AssessmentResult {
        TotalScore = total,
        RiskLevel = level,
        ComputedScores = new { total, level, item9_flag = criticalFlag },
        CriticalFlag = criticalFlag,
        CriticalDetails = criticalFlag
            ? $"Ítem 9 (ideación suicida) respondido con valor {item9} — requiere evaluación inmediata"
            : null
    };
}
```

### 6.3 Instrumento: CRIES-8

```csharp
public AssessmentResult ScoreCries8(Dictionary<int, int> answers)
{
    // Los ítems usan escala NO lineal: 0, 1, 3, 5
    // Intrusión: ítems impares (1, 3, 5, 7)
    // Evitación: ítems pares (2, 4, 6, 8)
    var intrusion = answers[1] + answers[3] + answers[5] + answers[7];
    var evitacion = answers[2] + answers[4] + answers[6] + answers[8];
    var total = intrusion + evitacion; // Rango: 0-40
    
    var level = total >= 17
        ? "Alto riesgo de Estrés Postraumático"
        : "Sin indicios clínicos de TEPT";
    
    return new AssessmentResult {
        TotalScore = total,
        RiskLevel = level,
        ComputedScores = new { intrusion, evitacion, total, level },
        CriticalFlag = false
    };
}
```

### 6.4 Instrumento: ASQ-A

```csharp
public AssessmentResult ScoreAsqA(Dictionary<int, int> answers)
{
    var question5 = answers.GetValueOrDefault(5, 0);
    var immediateRisk = question5 == 1; // 🚨 Riesgo inmediato
    
    // Positivo si cualquier pregunta 1-4 = Sí
    var anyPositive = answers.Where(kv => kv.Key <= 4).Any(kv => kv.Value == 1);
    
    string result;
    if (immediateRisk)
        result = "RiesgoInmediato";
    else if (anyPositive)
        result = "Positivo";
    else
        result = "Negativo";
    
    return new AssessmentResult {
        TotalScore = null,
        RiskLevel = result,
        ComputedScores = new { result, immediate_risk = immediateRisk },
        CriticalFlag = immediateRisk,
        CriticalDetails = immediateRisk
            ? "Pregunta 5 positiva — RIESGO INMEDIATO. No dejar al alumno solo, notificar autoridades."
            : null
    };
}
```

### 6.5 Instrumento: ASSIST-A (más complejo — scoring por sustancia)

```csharp
// Las respuestas llegan como un diccionario por sustancia
// { "Tabaco": {P1:1, P2:2, P3:0, ...}, "Alcohol": {P1:1, P2:4, ...}, ... }
public AssessmentResult ScoreAssistA(Dictionary<string, Dictionary<int, int>> answers)
{
    var substanceScores = new Dictionary<string, object>();
    
    foreach (var (substance, responses) in answers)
    {
        // Si P1 = 0 (nunca usó), puntaje = 0 para todo
        if (responses.GetValueOrDefault(1, 0) == 0)
        {
            substanceScores[substance] = new { score = 0, level = "Sin uso reportado" };
            continue;
        }
        
        // Puntaje = P2 + P3 + P4 + P5 + P6 + P7 (P1 NO suma)
        var score = responses.Where(kv => kv.Key >= 2 && kv.Key <= 7)
                             .Sum(kv => kv.Value);
        
        // Alcohol tiene umbrales distintos
        var level = substance == "Alcohol"
            ? score switch { <= 10 => "Bajo", <= 26 => "Moderado", _ => "Alto" }
            : score switch { <= 3  => "Bajo", <= 26 => "Moderado", _ => "Alto" };
        
        substanceScores[substance] = new { score, level };
    }
    
    // La clasificación general de riesgo es la más alta encontrada
    var overallLevel = substanceScores.Values.Cast<dynamic>()
        .Select(s => (string)s.level)
        .OrderByDescending(l => l == "Alto" ? 2 : l == "Moderado" ? 1 : 0)
        .First();
    
    return new AssessmentResult {
        TotalScore = null,
        RiskLevel = overallLevel,
        ComputedScores = substanceScores,
        CriticalFlag = false
    };
}
```

> **Nota (Fase 3): error en el nivel general de este código.** El ordenamiento da el mismo peso (0) a "Sin uso reportado" y a "Bajo", y como el orden es estable, en un empate gana la primera sustancia de la lista. Ejemplo: Tabaco sin uso y Alcohol en "Bajo" → el nivel general sale "Sin uso reportado" en vez de "Bajo". Se implementó corregido (decisión 4 de `specs/instruments.spec.md`): **Alto > Moderado > Bajo > Sin uso reportado**, y si ninguna sustancia se usó, el general es "Sin uso reportado". Puntajes y cortes por sustancia no cambian.

### 6.6 Clasificación automática de grupo A/B/C/D

Después de aplicar los instrumentos, el sistema asigna el grupo del alumno:

```csharp
public string AssignGroup(List<AssessmentResult> results)
{
    // Verificar alertas críticas primero
    if (results.Any(r => r.CriticalFlag))
        return "D"; // Riesgo grave → siempre grupo D
    
    // Verificar si algún instrumento indica riesgo grave o moderado
    var hasGrave = results.Any(r =>
        r.RiskLevel is "Grave" or "Alto" or "RiesgoInmediato" or
        "Depresión grave" or "Depresión moderadamente grave" or
        "Alto riesgo de Estrés Postraumático");
    
    if (hasGrave) return "C";
    
    var hasModerate = results.Any(r =>
        r.RiskLevel is "Moderada" or "Moderado" or "Positivo" or
        "Depresión moderada");
    
    if (hasModerate) return "B";
    
    var hasLeve = results.Any(r =>
        r.RiskLevel is "Leve" or "Depresión leve");
    
    return hasLeve ? "B" : "A";
}
```

### Mapa de grupos y su significado

| Grupo | Nivel de riesgo | Criterio | Acción |
|---|---|---|---|
| **A** | Sin riesgo | Todos los instrumentos en nivel mínimo/bajo | Psicoeducación y fortalecimiento |
| **B** | Riesgo leve | Al menos un instrumento en nivel leve | Vigilancia clínica, preconsulta |
| **C** | Riesgo moderado | Al menos un instrumento en nivel moderado/positivo | Valoración profesional, posible derivación |
| **D** | Riesgo grave | Alerta crítica activa o nivel grave en algún instrumento | Protocolo institucional + derivación urgente |

> **Resuelto en la Fase 4 (27/nov/2026):** las reglas definitivas están en `specs/classification.spec.md`, que sigue la tabla.

> **Nota (anotada en la Fase 3, se resuelve en la Fase 4): el código de `AssignGroup` contradice esta tabla.** El código asigna `C` a los niveles graves y `B` a los moderados y positivos; la tabla dice `D` = grave (o alerta crítica) y `C` = moderado/positivo. **Para la Fase 4 manda la tabla, no el código.** El código de arriba se conserva solo como referencia y se reescribirá en la spec de la Fase 4.

---

## 7. Pantallas del sistema

```
┌─────────────────────────────────────────────────────────────┐
│  LOGIN                                                      │
│  Usuario: [psicólogo@tecnm.mx    ]                         │
│  Contraseña: [***************]                             │
│  [         Entrar         ]                                │
└──────────────────────┬──────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────────────────┐
│  DASHBOARD PRINCIPAL                                        │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐            │
│  │ Citas hoy  │  │ Alertas    │  │  Alumnos   │            │
│  │     5      │  │  🚨 2      │  │    120     │            │
│  └────────────┘  └────────────┘  └────────────┘            │
│                                                             │
│  📅 AGENDA DE HOY                                          │
│  ─────────────────────────────────────────────────────     │
│  9:00 │ García López J.   │ Seguimiento     │ [Ver]        │
│  10:00│ Martínez Ruiz A.  │ 1ra evaluación  │ [Ver]        │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  TABLA DE ALUMNOS                        [+ Nuevo alumno]  │
│  Buscar: [_____________]                                   │
│                                                             │
│  Matrícula  │ Nombre       │ Grupo │ Última eval │ Alertas │
│  ──────────────────────────────────────────────────────    │
│  M20240001  │ Ana Ruiz     │ [A]   │ 15/oct/2026 │        │
│  M20240002  │ Luis Torres  │ [C]   │ 20/oct/2026 │        │
│  M20240003  │ María López  │ [D]   │ 22/oct/2026 │ 🚨     │
│  M20240004  │ Pedro Gómez  │ —     │ Sin clasif. │        │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  APLICAR INSTRUMENTO — GAD-7                               │
│  Alumno: María López  Matrícula: M20240003                 │
│                                                             │
│  "Durante las últimas dos semanas, ¿con qué frecuencia     │
│   te han molestado los siguientes problemas?"              │
│                                                             │
│  1. Sentirse nervioso(a), ansioso(a)                       │
│     ○ Nunca  ○ Varios días  ● Más de la mitad  ○ Casi siempre│
│                                                             │
│  2. No poder controlar la preocupación                     │
│     ○ Nunca  ○ Varios días  ○ Más de la mitad  ● Casi siempre│
│                                                             │
│  [← Anterior]                      [Siguiente → ]         │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  RESULTADO — GAD-7                                         │
│                                                             │
│          Puntaje obtenido: 14 / 21                         │
│                                                             │
│           ████████████████░░░░░  67%                       │
│                                                             │
│          Nivel: MODERADA                                   │
│          "Probable trastorno de ansiedad"                  │
│                                                             │
│  📋 Siguiente instrumento recomendado: PHQ-9A              │
│  [Aplicar PHQ-9A]          [Guardar y continuar →]         │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  🚨 ALERTA CRÍTICA — ACCIÓN REQUERIDA                      │
│                                                             │
│  Alumno: María López                                       │
│  Instrumento: PHQ-9A                                       │
│                                                             │
│  El ítem 9 fue respondido positivamente:                   │
│  "Pensamientos de que sería mejor estar muerto/a"          │
│                                                             │
│  ACCIÓN OBLIGATORIA:                                       │
│  ✓ Evaluación inmediata                                    │
│  ✓ Exploración de riesgo suicida                          │
│  ✓ No dejar al alumno sin acompañamiento                  │
│                                                             │
│  [Registrar acciones tomadas]                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 8. Fases de desarrollo

### FASE 0 — Preparación del ambiente (1-2 días)

- [ ] Clonar el repositorio del docente
- [ ] Instalar Docker Desktop
- [ ] Ejecutar `bash scripts/setup-dev.sh`
- [ ] Verificar que funciona el login con los usuarios demo
- [ ] Leer `BACKEND_ARCHITECTURE.md` y `FRONTEND_ARCHITECTURE.md`

---

### FASE 1 — Psicólogo y Auth extendida (2-3 días) — ✅ COMPLETADA

**¿Qué lograremos?** El psicólogo puede iniciar sesión y el sistema lo reconoce con su rol especial.

**Base de datos:**
- Agregar valor `'Psychologist'` al check de `users.role`
- Crear tabla `psychologists`
- Insertar el departamento de Psicología en `departments`
- Insertar psicólogos de prueba

**Backend (`Modules/Psychologists/`):**
- `GET /api/auth/me` **no se modifica**: solo devuelve el nuevo valor posible de `role` (`"Psychologist"`). Decisión de la spec (`specs/psychologists.spec.md`): el contrato de autenticación es compartido y no se cambia.
- `GET /api/psychologists/me` devuelve la ficha del psicólogo en sesión (ficha + empleado + persona). Respuestas: `200` ficha propia · `401` sin sesión · `403` rol distinto de `Psychologist` · `404` rol `Psychologist` sin ficha vigente.
- Autorización por rol `Psychologist` (el endpoint nunca acepta un `personId` ajeno).
- **Estado:** ✅ completado y verificado. Compila y pasaron las pruebas de humo: 200, 403, 401 y 404 (rol sin ficha y ficha inactiva).

**Frontend (`psychologist-dashboard/`) — ✅ completado y verificado:**
- Spec del módulo (en SDD va antes del código)
- Guard de ruta: si rol = `Psychologist` → redirige al dashboard del psicólogo
- Vista del dashboard (usa `GET /api/psychologists/me` para los datos del psicólogo)
- Layout con sidebar de navegación
- Verificado: build y `check-layout.mjs` pasan; casos 404 y 401 probados en el navegador.

---

### FASE 2 — Agenda y Citas (3-4 días)

**¿Qué lograremos?** El psicólogo ve sus citas del día al entrar al sistema.

**Base de datos:**
- Crear tabla `appointments`

**Backend (`Modules/Appointments/`):**
- `GET /api/appointments/today` — citas de hoy
- `GET /api/appointments` — todas con filtros
- `POST /api/appointments` — agendar nueva cita
- `PATCH /api/appointments/{id}/status` — actualizar estado

**Frontend (`appointments/`):**
- Vista de agenda diaria/semanal en el dashboard
- Tarjetas de citas con nombre, hora y motivo
- Formulario para agendar nueva cita con búsqueda de alumno

---

### FASE 3 — Instrumentos Clínicos y Scoring (5-6 días)

**¿Qué lograremos?** Los 5 instrumentos digitalizados con cálculo automático de puntajes. **Esta es la parte que reemplaza al Excel.**

**Base de datos:**
- Crear tablas `clinical_instruments`, `instrument_items`, `assist_substances`
- **Insertar datos semilla** (seeds) con todos los ítems y opciones de respuesta de los 5 instrumentos

**Backend (`Modules/Instruments/`):**
- `GET /api/instruments` — catálogo de instrumentos
- `GET /api/instruments/{id}/items` — ítems de un instrumento
- `POST /api/assessments/apply` — aplicar instrumento, calcular puntaje automáticamente
- Clase `ScoringService` con lógica específica para cada uno de los 5 instrumentos

**Frontend (`instruments/` y `student-assessments/`):**
- Formulario dinámico de aplicación de instrumento
- Visualización de resultados con barras de progreso y niveles de color
- Alertas críticas para PHQ-9A ítem 9 y ASQ-A Q5

---

### FASE 3B — Tamizaje por Google Form e importación CSV (agregada el 24/nov/2026)

**¿Por qué?** Aclaración de diseño del departamento: los alumnos contestan **fuera del sistema**, en un Google Form con sus datos de identificación y los 5 instrumentos. El psicólogo exporta las respuestas como CSV y las importa. Las pantallas de la Fase 3, donde el psicólogo aplica un instrumento en consulta, se conservan.

**Spec:** `specs/screenings.spec.md` (y las locales de backend y frontend).

**Base de datos:**
- Tablas `screening_imports` (cada importación) y `screening_submissions` (cada respuesta del formulario; clave única matrícula + marca temporal).
- `student_assessments.source` (`Manual` | `Import`) y `submission_id`.
- Vista `v_student_latest_screening`.
- Carreras del campus en `programs`.

**Backend (`Modules/Screenings/`):**
- Lector de CSV propio, separado del servicio de importación, que recibe filas sin importar su origen (más adelante podría ser Google Sheets).
- Vista previa sin guardar, confirmación en una transacción e importaciones incrementales sin duplicar.
- Alumnos nuevos sin cuenta de usuario.
- Mismas validaciones y `ScoringService` de la Fase 3.
- "Revisar de inmediato" para toda fila con respuesta crítica, aunque se rechace.

**Frontend (`screenings/`):**
- Importar con vista previa y resumen.
- Lista de alumnos tamizados con búsqueda, filtros, orden y paginación.
- Historial por alumno.
- Los textos hablan de "tamizaje" y "nivel de riesgo", nunca de diagnóstico.

**Google Form:** lo crea un script de Apps Script en `scripts/google-form/`, con los códigos y textos exactos del catálogo.

**Relación con la Fase 4:** la clasificación A/B/C/D usará estos tamizajes.

---

### FASE 4 — Clasificación de Alumnos A/B/C/D (3-4 días)

**¿Qué lograremos?** Después de aplicar los instrumentos, el sistema asigna automáticamente el grupo del alumno.

> **Cambio aprobado el 27/nov/2026 (spec `specs/classification.spec.md`):** el grupo **se calcula al consultar** con la aplicación más reciente de cada instrumento; no se guarda ni se "asigna" con un `POST`. Por eso no se crean `student_classifications` ni `POST /api/students/{id}/classify`: el grupo se agrega a `GET /api/screenings/students` (con filtro `group` y orden `sort=group`) y a `GET /api/screenings/students/{id}` (con la explicación). Si el departamento pide auditoría de cambios de grupo, se agrega en la Fase 5 como bitácora. Lo de abajo es el texto original.

**Base de datos (original):**
- Crear tabla `student_assessments`
- Crear tabla `student_classifications`

**Backend (original):**
- `POST /api/students/{id}/classify` — asignar grupo basado en resultados
- `GET /api/students/{id}/classification` — grupo actual del alumno
- `GET /api/students` — tabla de alumnos con su grupo

**Frontend:**
- Tabla de alumnos con badge de color por grupo (A=verde, B=amarillo, C=naranja, D=rojo)
- Flujo completo: seleccionar alumno → aplicar batería de instrumentos → ver grupo asignado

---

### FASE 5 — Expediente del Alumno y Reportes (4-5 días)

> **Fase 5 reducida (aprobada el 27/nov/2026, `specs/patient-records.spec.md`).**
> - **Qué se hizo:**
>   - Contadores en el panel (`GET /api/screenings/summary`).
>   - Expediente del alumno (`GET /api/patients/{studentId}/record`, pantalla `/screenings/students/:id/record`).
>   - PDF con jsPDF.
> - **Sin tablas nuevas:** se reutilizan `GroupClassifier` y las consultas existentes.
> - **Pendiente:** `patient_follow_ups`, cómo se da por atendida una alerta (D-3), la bitácora de grupos y los reportes `/api/reports/*`.
>
> Lo de abajo es el texto original.

**¿Qué lograremos?** Vista completa del historial del alumno y exportación de datos.

**Base de datos:**
- Crear tabla `patient_follow_ups`

**Backend (`Modules/PatientRecords/`):**
- `GET /api/patients/{studentId}/record` — expediente completo
- `GET /api/reports/groups-distribution` — distribución de grupos (para estadísticas)
- `GET /api/reports/alerts` — alumnos con alertas críticas activas

**Frontend (`patient-records/`):**
- Ficha del alumno: datos + grupo + historial de evaluaciones + seguimiento
- Timeline de atención
- Exportación a PDF del expediente con jsPDF (corrección del 27/nov/2026: jsPDF **no** viene en la plantilla base; se instala en la Fase 5 con `npm install jspdf`)

---

## 9. Convenciones que seguiremos

El repositorio tiene reglas estrictas que **debemos respetar**:

1. **SDD (Spec-Driven Development):** Antes de escribir código, escribir el archivo `specs/` del módulo.
2. **Idioma del código:** Inglés para variables, clases, archivos y rutas de API.
3. **Idioma de la interfaz:** Español de México para todo texto visible al usuario.
4. **Fat Services:** La lógica de negocio (incluyendo scoring) va en el Service, no en el Controller.
5. **DTOs desacoplados:** Las entidades de EF Core nunca salen por la API directamente.
6. **Sin SQL crudo:** Solo LINQ sobre EF Core.
7. **Prevención de doble petición:** Deshabilitar botones mientras carga.

---

## 10. Cómo trabajaremos con Claude Code

```
1. Josue describe la funcionalidad o módulo
2. Claude Code escribe la especificación (specs/*.spec.md)
3. Josue revisa y aprueba la spec
4. Claude Code implementa el backend (Controller + Service + DTOs + EF migrations)
5. Claude Code implementa el frontend (View + composable + API client + types)
6. Josue prueba en el navegador
7. Ajustes y mejoras
```

---

## 11. Pendientes (confirmación con el departamento)

- [ ] Confirmar exactamente en qué parte del proceso se aplica cada instrumento
  - ¿La "encuesta socioemocional inicial" del step 2 usa los 5 instrumentos juntos, o hay un instrumento de clasificación separado?
- [ ] Confirmar cuántos psicólogos usarán el sistema
- [ ] Confirmar si la **Escala de Estrés** y el **C-SSRS** mencionados en el documento SOMOS también deben implementarse (no se proporcionaron formatos)
- [ ] Lista de requerimientos adicionales del departamento (mencionada por Josue pero aún pendiente)
- [ ] ¿El CRIES-8 se aplica solo cuando el alumno reportó un evento traumático, o es parte de la batería regular?
- [ ] **Flujo original de clasificación.** La idea inicial era: encuesta de clasificación → el alumno cae en un grupo (A/B/C/D) → **según su grupo** se le aplican las pruebas para detectar alguna enfermedad o discapacidad. El plan v2 funciona al revés (los 5 instrumentos determinan el grupo). Confirmar con el departamento cuál es el flujo real, porque cambia el diseño de las Fases 3 y 4.
- [ ] ¿Hay **encuestas distintas por carrera** o son las mismas para todos los alumnos?
- [ ] **Roles exactos de los psicólogos:** ¿todos tienen los mismos permisos o hay roles distintos (por ejemplo, un coordinador que ve a todos los alumnos)?
- [ ] **Instrumentos para adolescentes aplicados a universitarios.** PHQ-9A y ASQ-A están pensados para adolescentes y ASSIST-A para 12–17 años, pero casi todos los alumnos del TecNM son mayores de edad. ¿El departamento los aplica igual a universitarios, o deberían usarse las versiones para adultos? (Por ahora el sistema no filtra por edad y muestra la población solo como dato.)
- [x] **ASSIST: pregunta P5 con tabaco.** En el ASSIST original la P5 (incumplimiento de responsabilidades) no se aplica al tabaco. **Resuelto (26/nov/2026):** el PDF del departamento (`docs/fuentes-departamento/ASSIST-A.pdf`) sí incluye Tabaco en la tabla de la P5, así que se queda como el plan.
- [ ] **ASSIST-A autoaplicado.** El PDF del ASSIST-A del departamento indica "Aplicación: Entrevista estructurada". En el sistema se incluye en el Google Form, que el alumno contesta solo. Hay que confirmar con el departamento si se puede autoaplicar o si debe quedar solo en consulta (pantalla de la Fase 3).
- [ ] **Redacción para lectura directa del alumno.** El formulario usa los títulos cortos del catálogo (en consumo de sustancias, "Tabaco · Deseo intenso o urgencia de consumo (últimos 3 meses)"), porque el PDF del ASSIST-A no trae la redacción completa de cada pregunta (es un formato de entrevista). El departamento debe validar que esa redacción se entiende al leerla el alumno. Además, el periodo "(últimos 3 meses)" de P3, P4 y P5 es una **inferencia** del encabezado del PDF ("Periodo: Vida y últimos 3 meses"); el PDF solo lo indica para P2 (P6 y P7 lo traen en sus opciones).
- [ ] **Reglas provisionales de la clasificación A/B/C/D (Fase 4, 27/nov/2026).** Se implementaron así, pendientes de validar por el departamento (detalle en `specs/classification.spec.md`):
  - **D-3. Alertas críticas:** toda alerta registrada (PHQ-9A ítem 9 o ASQ-A pregunta 5), aunque sea antigua, sigue activa y deja al alumno en el grupo D, mostrando su fecha. Falta definir cómo y quién da por atendida una alerta (Fase 5).
  - **D-4. PHQ-9A "Depresión moderadamente grave" (15–19)** → grupo D (la tabla no lo menciona).
  - **D-5. CRIES-8 "Alto riesgo de Estrés Postraumático" (≥ 17)** → grupo C.
  - **D-6. ASSIST-A "Alto" (≥ 27)** en cualquier sustancia → grupo D.
  - **D-7. Tabaco:** cuenta igual que las demás sustancias; con 4 puntos ya es Moderado y lleva a C.
  - **D-8. Instrumentos sin responder:** CRIES-8 es opcional. Si falta GAD-7, PHQ-9A, ASQ-A o ASSIST-A, el grupo B/C/D se muestra como "incompleto", y nunca se asigna A ("Sin grupo · tamizaje incompleto").
  - **D-9. Vigencia:** los resultados no caducan; cuenta el más reciente de cada instrumento, aunque sea antiguo.
- [ ] **Cómo debe presentarse el formulario al alumno.** Para que no se sienta evaluado, desde el 27/nov/2026 el formulario no muestra nombres de instrumentos: las preguntas son solo su texto y las secciones tienen títulos neutros ("Parte 1 de 5 · Cómo te has sentido últimamente", "Parte 2 de 5 · Tu ánimo y tu energía", "Parte 3 de 5 · Experiencias difíciles", "Parte 4 de 5 · Pensamientos y sentimientos", "Parte 5 de 5 · Consumo de sustancias"). Confirmar con el departamento:
  - si está de acuerdo con esta presentación y con esos títulos;
  - el título del formulario (hoy "Tamizaje socioemocional — Departamento de Psicología TecNM Monclova");
  - si la sección de identificación debe ir al inicio o al final;
  - si se quita la línea "Población: …" de cada sección, como se hizo (dato del instrumento, no instrucción para el alumno), o se vuelve a mostrar.
- [ ] **Regla de matrícula (27/nov/2026, `specs/student-number.spec.md`).**
  - Una letra (la de la carrera) seguida de 8 o 9 dígitos, como `I21500123`. El sistema la normaliza y rechaza las que no cumplen. No se verifica que la letra coincida con la carrera.
  - Catálogo de letras de referencia: N Industrial, I Informática, G Gestión Empresarial, M Mecánica, H Energías Renovables y E Electrónica. **No está confirmado por el departamento que la lista esté completa**; solo se usa para datos de prueba y documentación.
  - El campus no tiene Ingeniería en Sistemas Computacionales: se eliminó de los datos (migración 006 y seed).
- [ ] **Texto de la introducción del formulario (provisional).** Texto actual, pendiente de validación del departamento: «Este cuestionario es del Departamento de Psicología del TecNM Campus Monclova. Nos ayuda a conocer cómo te encuentras, para ofrecerte apoyo a tiempo si lo necesitas. Tus respuestas son confidenciales: solo las lee el personal de psicología del departamento. Si tus respuestas indican que podrías necesitar apoyo, el Departamento de Psicología se pondrá en contacto contigo. No es un examen: no hay respuestas buenas ni malas. Es un tamizaje; sus resultados no constituyen un diagnóstico.» Mientras no se valide, el formulario muestra la nota "[Texto provisional, pendiente de validación del Departamento de Psicología.]". Confirmar también:
  - quién lee exactamente las respuestas (¿solo psicólogos, o también coordinación o tutores?) y los límites de la confidencialidad;
  - en cuánto tiempo y por qué medio se contacta al alumno;
  - si se agregan datos de contacto de apoyo inmediato (por ejemplo, el teléfono del departamento o una línea de crisis), porque el formulario incluye preguntas de riesgo suicida;
  - si hace falta un aviso de privacidad o consentimiento informado.


## 12. Comportamientos conocidos de la plantilla (sugerencias para el docente)

Comportamientos que vienen de la plantilla base, no de nuestros módulos. Se dejan como están para no modificar archivos compartidos; se anotan como sugerencia.

- **El modo claro u oscuro no se recuerda al recargar (27/nov/2026).** `frontend/src/shared/composables/useTheme.ts` arranca siempre con la preferencia del sistema operativo (`prefers-color-scheme`) y el interruptor "Modo oscuro" solo cambia el tema en memoria. Si el equipo está en modo oscuro y el usuario elige claro, al recargar la página vuelve a oscuro (y al revés). Pasa en todas las pantallas (comprobado en Panel, Agenda y Tamizajes). Es el comportamiento documentado en `useTheme-spec.md` ("Recargar aplicación vuelve a preferencia del sistema"; "Persistencia de preferencia queda fuera de alcance actual").
  - **Decisión inicial:** dejarlo como estaba.
  - **Actualización (29/nov/2026):** con autorización del usuario se cambió `useTheme.ts`. La elección se guarda en `localStorage` (clave `tecnm-theme`) y se lee al arrancar. El tema del sistema solo se usa si nunca se eligió uno, y hay `try/catch` por si no hay almacenamiento. También se actualizó `useTheme-spec.md`.
- **Seed con una carrera que no existe en el campus (27/nov/2026).** `seed-development.sql` creaba "Ingeniería en Sistemas Computacionales" (ISC) y ponía en ella a los alumnos demo `M20260001`, `M20240006` y `M20220002`.
  - **Decisión:** se cambió el seed. Los alumnos pasan a Ingeniería Informática como `I20260001`, `I20240006` y `I20220002`, sin la carrera ISC. El título profesional de Alex Moreno pasa a Ingeniería Informática.
  - **Para comentar con el docente:** la lista completa de cambios a archivos de la plantilla está en `specs/student-number.spec.md`.
- **"Atrás" tras cerrar sesión mostraba la pantalla protegida (29/nov/2026).** Era el bfcache del navegador: al volver a una página de otro documento, Chrome la restaura entera desde su caché, sin pasar por el guard ni por la API.
  - **Corrección** (archivos de la plantilla):
    - `frontend/docker/default.conf`: `index.html` con `Cache-Control: no-store`.
    - `src/app/router/index.ts`: revalidación de la sesión en `pageshow` con `persisted`.
    - `src/modules/auth/composables/useCurrentUser.ts`: al limpiar la sesión se descarta la consulta a `/auth/me` en curso.
  - Detalle en `frontend/src/modules/auth/specs/auth.spec.md`.

---

*Plan v2.0 elaborado el 27/oct/2026 con los formatos reales del departamento de psicología*  
*Instrumentos implementados: GAD-7 · PHQ-9A · CRIES-8 · ASQ-A · ASSIST-A*  
*Flujo de proceso: Programa SOMOS Universidades*
