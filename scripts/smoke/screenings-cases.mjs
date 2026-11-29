// Pruebas de humo de la Fase 3B (tamizajes importados desde CSV) contra la API REAL.
// Reproduce los casos I1–I27 de specs/screenings.spec.md e imprime esperado contra obtenido.
//
// Uso (con los contenedores arriba):   node scripts/smoke/screenings-cases.mjs
// Variables opcionales: API_URL, DB_CONTAINER, DEMO_PASSWORD (igual que assessments-cases.mjs).
//
// Datos: todos los CSV se generan con datos FICTICIOS en una carpeta temporal del sistema (nunca en el repo).
// Limpieza: al final borra SOLO lo que creó esta corrida (sus importaciones, respuestas, aplicaciones y los
// alumnos ficticios con matrícula {letra}99<corrida de 4 dígitos><nn>…, specs/student-number.spec.md), y muestra los conteos antes y después.
import { execFileSync } from 'node:child_process'
import { randomInt, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const API = process.env.API_URL ?? 'https://localhost:6120/api'
const DB = process.env.DB_CONTAINER ?? 'tecnm-identity-postgres'
const PASSWORD = process.env.DEMO_PASSWORD ?? 'TecNM-Demo-2026!'
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname)) { console.error('Este script solo se ejecuta contra localhost.'); process.exit(1) }
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const RUN = randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase()
// Matrículas ficticias válidas (regla: letra + 8 o 9 dígitos): {letra}99{NRUN}{nn}. El año 99 marca la prueba.
const NRUN = String(randomInt(0, 10000)).padStart(4, '0')
const OURS_SQL = `student_number ~ '^[A-Z]99${NRUN}[0-9]{2,3}$'`
const isOurs = (number) => new RegExp(`^[A-Z]99${NRUN}[0-9]{2,3}$`).test(number)
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tamizaje-prueba-'))
const ANA = { number: 'I20260001', first: 'Ana Sofía', last: 'López', second: 'García' }
const results = []
const importIds = new Set()
let manualAssessmentId = null

// ---------- utilidades ----------
const psql = (sql) => execFileSync('docker', ['exec', DB, 'sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1 -c "$1"', 'sh', sql], { encoding: 'utf8' }).trim()
const count = (table, where = 'true') => Number(psql(`SELECT count(*) FROM ${table} WHERE ${where}`))

async function login(username) {
  const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) })
  if (res.status !== 200) throw new Error(`No se pudo iniciar sesión como ${username} (HTTP ${res.status}).`)
  return res.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ')
}
async function call(method, url, cookie, { json, file, fileName = 'respuestas.csv' } = {}) {
  const headers = cookie ? { Cookie: cookie } : {}
  let body
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json) }
  if (file) { body = new FormData(); body.append('file', new Blob([file], { type: 'text/csv' }), fileName) }
  const res = await fetch(`${API}${url}`, { method, headers, body })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { status: res.status, data }
}
function record(id, expected, obtained, ok) {
  results.push({ id, ok })
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${id.padEnd(5)} esperado: ${expected}\n${' '.repeat(12)}obtenido: ${obtained}`)
}
const msg = (r) => `HTTP ${r.status}${r.data?.message ? ` «${r.data.message}»` : ''}`

// ---------- construcción de CSV ficticios ----------
let HEADERS = []
let LABELS = {}            // LABELS[code][itemNumber][value] = etiqueta
let TEXTS = {}             // TEXTS[code][itemNumber] = texto de la pregunta (catálogo)
let PERIODS = {}           // PERIODS[code] = periodo del instrumento (catálogo)
const SUBSTANCES = ['Tabaco', 'Alcohol', 'Cannabis', 'Cocaína', 'Anfetaminas/Estimulantes', 'Inhalantes', 'Sedantes/Hipnóticos']
const SHORT = { GAD7: 'GAD-7', PHQ9A: 'PHQ-9A', CRIES8: 'CRIES-8', ASQA: 'ASQ-A', ASSISTA: 'ASSIST-A' }
const FUNCTIONAL = '¿Qué tan difícil ha sido realizar tus actividades?'
const EVENT = 'Describe el evento traumático'
const COUNTS = { GAD7: 7, PHQ9A: 9, CRIES8: 8, ASQA: 5, ASSISTA: 7 }
const range = (n) => Array.from({ length: n }, (_, i) => i + 1)

// Claves internas en el orden del formulario: 'GAD7-1' … 'GAD7-F', 'CRIES8-E', 'ASSISTA-P2|Tabaco'.
const formKeys = () => [
  ...range(7).map((n) => `GAD7-${n}`), 'GAD7-F',
  ...range(9).map((n) => `PHQ9A-${n}`),
  'CRIES8-E', ...range(8).map((n) => `CRIES8-${n}`),
  ...range(5).map((n) => `ASQA-${n}`),
  ...SUBSTANCES.flatMap((s) => range(7).map((n) => `ASSISTA-P${n}|${s}`)),
]
const splitKey = (key) => {
  const assist = key.match(/^ASSISTA-P(\d+)\|(.+)$/)
  if (assist) return { code: 'ASSISTA', k: assist[1], substance: assist[2] }
  const [code, k] = key.split('-')
  return { code, k }
}
const textOf = ({ code, k }) => (k === 'F' ? FUNCTIONAL : k === 'E' ? EVENT : TEXTS[code][k])
// Formato actual (sin prefijo): "Texto"; en ASSIST-A "Sustancia · Texto".
const plainTitle = (key) => { const p = splitKey(key); return p.substance ? `${p.substance} · ${textOf(p)}` : textOf(p) }
// Formato con prefijo legible (26/nov/2026): "GAD-7 · 1. Texto", "ASSIST-A · Tabaco · 2. Texto".
const prefixTitle = (key) => {
  const p = splitKey(key)
  if (p.substance) return `ASSIST-A · ${p.substance} · ${p.k}. ${textOf(p)}`
  return `${SHORT[p.code]} · ${p.k === 'F' ? 'Pregunta funcional' : p.k === 'E' ? 'Evento' : p.k}. ${textOf(p)}`
}
// Formato con código técnico (primer formulario): "GAD7-1. Texto", "ASSISTA-P2. Texto [Tabaco]".
const legacyTitle = (key) => { const p = splitKey(key); return p.substance ? `ASSISTA-P${p.k}. ${textOf(p)} [${p.substance}]` : `${p.code}-${p.k}. ${textOf(p)}` }
let KEY_OF = new Map()     // título sin prefijo → clave interna
const headerFor = (key) => plainTitle(key)
const assistHeader = (n, substance) => plainTitle(`ASSISTA-P${n}|${substance}`)
const toLegacy = (header) => (KEY_OF.has(header) ? legacyTitle(KEY_OF.get(header)) : header)
const toPrefixed = (header) => (KEY_OF.has(header) ? prefixTitle(KEY_OF.get(header)) : header)
const renameRow = (row, rename) => Object.fromEntries(Object.entries(row).map(([key, value]) => [rename(key), value]))

let tsCounter = 0
// Marcas temporales ficticias en 2025 (formato de Google Forms en México), distintas en cada corrida.
const BASE_MINUTE = parseInt(RUN.slice(0, 4), 16) % 50000
function stamp(offsetMinutes = tsCounter++) {
  const date = new Date(Date.UTC(2025, 0, 1, 12, 0, 0) + (BASE_MINUTE + offsetMinutes * 7) * 60_000)
  const pad = (v) => String(v).padStart(2, '0')
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`
}
const fakeNumber = (n, letter = 'I') => `${letter}99${NRUN}${String(n).padStart(2, '0')}`
const fakeEmail = (n) => `zzt${RUN.toLowerCase()}${n}@prueba-tamizaje.example`

// row: identificación + respuestas como VALORES; aquí se convierten a la ETIQUETA (como exporta Google).
function buildRow(spec) {
  const cells = {}
  cells['Marca temporal'] = spec.ts
  cells['Dirección de correo electrónico'] = spec.email ?? ''
  cells['Matrícula'] = spec.number ?? ''
  cells['Nombre(s)'] = spec.first ?? ''
  cells['Apellido paterno'] = spec.last ?? ''
  cells['Apellido materno'] = spec.second ?? ''
  cells['Carrera'] = spec.program ?? 'Ingeniería Informática'
  cells['Semestre'] = spec.semester ?? '3'
  cells['Año de ingreso'] = spec.year ?? '2024'
  const put = (code, n, value) => { if (value !== undefined && value !== null) cells[headerFor(`${code}-${n}`)] = typeof value === 'string' ? value : LABELS[code][n][value] }
  const gad = spec.gad === undefined ? [0, 0, 0, 0, 0, 0, 0] : spec.gad
  const phq = spec.phq === undefined ? [0, 0, 0, 0, 0, 0, 0, 0, 0] : spec.phq
  const asq = spec.asq === undefined ? [0, 0, 0, 0, 0] : spec.asq
  gad?.forEach((v, i) => put('GAD7', i + 1, v))
  if (spec.gadF !== undefined) cells[headerFor('GAD7-F')] = spec.gadF
  phq?.forEach((v, i) => put('PHQ9A', i + 1, v))
  spec.cries?.forEach((v, i) => put('CRIES8', i + 1, v))
  if (spec.criesE !== undefined) cells[headerFor('CRIES8-E')] = spec.criesE
  asq?.forEach((v, i) => put('ASQA', i + 1, v))
  // ASSIST-A por defecto: todas las sustancias P1 = No y P2–P7 en "Nunca"/"No" (así llega la cuadrícula de Google).
  if (spec.assist !== null) {
    for (const substance of SUBSTANCES) {
      const values = spec.assist?.[substance] ?? [0, 0, 0, 0, 0, 0, 0]
      values.forEach((v, i) => { if (v !== null) cells[assistHeader(i + 1, substance)] = typeof v === 'string' ? v : LABELS.ASSISTA[i + 1][v] })
    }
  }
  return cells
}
function csvField(value, forceQuotes) {
  const text = String(value ?? '')
  return forceQuotes || /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
function toCsv(rows, { headers = HEADERS, bom = false, crlf = false, quoteAll = false } = {}) {
  const eol = crlf ? '\r\n' : '\n'
  const lines = [headers.map((h) => csvField(h, quoteAll)).join(',')]
  for (const row of rows) lines.push(headers.map((h) => csvField(row[h] ?? '', quoteAll)).join(','))
  const text = (bom ? '﻿' : '') + lines.join(eol) + eol
  const file = path.join(TMP, `caso-${randomUUID().slice(0, 8)}.csv`)
  fs.writeFileSync(file, text)
  return fs.readFileSync(file)
}

// ---------- casos ----------
async function main() {
  before = {
    people: count('people'), students: count('students'), users: count('users'),
    imports: count('screening_imports'), submissions: count('screening_submissions'), assessments: count('student_assessments'),
  }
  console.log(`Corrida ${RUN} · CSV temporales en ${TMP}\nAntes: ${JSON.stringify(before)}\n`)
  const psi = await login('psicologo')
  const psi2 = await login('psicologo2')

  // Plantilla y catálogo
  const template = await call('GET', '/screening-imports/template', psi)
  HEADERS = await (async () => {
    const res = await fetch(`${API}/screening-imports/template`, { headers: { Cookie: psi } })
    const text = (await res.text()).replace(/^﻿/, '').trim()
    return parseCsvLine(text)
  })()
  for (const code of ['GAD7', 'PHQ9A', 'CRIES8', 'ASQA', 'ASSISTA']) {
    const detail = await call('GET', `/instruments/${code}/items`, psi)
    LABELS[code] = Object.fromEntries(detail.data.items.map((item) => [item.itemNumber, Object.fromEntries(item.options.map((o) => [o.value, o.label]))]))
    TEXTS[code] = Object.fromEntries(detail.data.items.map((item) => [item.itemNumber, item.questionText]))
    PERIODS[code] = detail.data.evalPeriod
  }
  KEY_OF = new Map(formKeys().map((key) => [plainTitle(key), key]))
  const plainOk = JSON.stringify(HEADERS.slice(9)) === JSON.stringify(formKeys().map(plainTitle))
  record('T1', 'plantilla HTTP 200 con 89 columnas; preguntas sin prefijo, en el orden del formulario', `HTTP ${template.status} con ${HEADERS.length} columnas · sin prefijo y en orden: ${plainOk} (ej. «${HEADERS[9]}», «${HEADERS[60]}»)`, template.status === 200 && HEADERS.length === 89 && plainOk)

  // K2: el script de Apps Script produce exactamente los encabezados que espera el importador.
  const simulated = simulateAppsScript()
  const formHeaders = simulated.columns
  const sameHeaders = JSON.stringify([...formHeaders].sort()) === JSON.stringify([...HEADERS].sort())
  record('K2', 'encabezados del Google Form (simulado) = plantilla del sistema', sameHeaders ? `iguales (${formHeaders.length})` : `DISTINTOS: faltan ${HEADERS.filter((h) => !formHeaders.includes(h)).slice(0, 3)} / sobran ${formHeaders.filter((h) => !HEADERS.includes(h)).slice(0, 3)}`, sameHeaders)

  // K3: ASSIST-A en secciones; P1 "No" salta a la siguiente sustancia, "Sí" a sus P2–P7; sin cuadrículas.
  const seq = simulated.sequence
  const problems = []
  if (seq.some((item) => item.kind === 'grid')) problems.push('hay cuadrículas')
  const assistPage = (substance) => `Parte 5 de 5 · Consumo de sustancias: ${substance}`
  SUBSTANCES.forEach((substance, index) => {
    const p1 = seq.find((item) => item.title === assistHeader(1, substance))
    if (!p1) { problems.push(`falta P1 de ${substance}`); return }
    const yes = p1.choices.find((choice) => choice.value === 'Sí')
    const no = p1.choices.find((choice) => choice.value === 'No')
    if (yes?.target?.title !== `${assistPage(substance)} (continuación)`) problems.push(`${substance}: "Sí" no va a su P2–P7`)
    const nextTitle = SUBSTANCES[index + 1] ? assistPage(SUBSTANCES[index + 1]) : 'SUBMIT'
    const noTarget = typeof no?.target === 'string' ? no.target : no?.target?.title
    if (noTarget !== nextTitle) problems.push(`${substance}: "No" va a «${noTarget}» y no a «${nextTitle}»`)
    if (!p1.required) problems.push(`${substance}: P1 no es obligatoria`)
    const page = seq.indexOf(seq.find((item) => item.kind === 'page' && item.title === `${assistPage(substance)} (continuación)`))
    const after = seq.slice(page + 1, page + 7)
    if (!after.every((item, i) => item.kind === 'question' && item.required && item.title === assistHeader(i + 2, substance)))
      problems.push(`${substance}: P2–P7 no están completas u obligatorias después de su sección`)
    if (![3, 4, 5].every((n) => after[n - 2]?.title.endsWith('(últimos 3 meses)'))) problems.push(`${substance}: P3–P5 sin el periodo`)
  })
  const sample = seq.find((item) => item.title === assistHeader(6, 'Alcohol'))
  record('K3', 'ASSIST-A sin cuadrícula: 2 secciones por sustancia; P1 "No" → siguiente sustancia (la última envía), "Sí" → su P2–P7 obligatorias; P3–P5 con "(últimos 3 meses)"; opciones de P6 con coma',
    problems.length ? problems.join(' · ') : `navegación correcta en las 7 sustancias · ejemplo P6: «${sample?.title}»: «${sample?.choices.map((c) => c.value).join(' | ')}»`,
    problems.length === 0 && sample?.choices.map((c) => c.value).join('|') === 'No|Sí, últimos 3 meses|Sí, antes')

  // K4: títulos = texto exacto del catálogo, sin nombre de instrumento ni código.
  const instrumentName = /\b(GAD|PHQ|CRIES|ASQ|ASSIST)/   // en mayúsculas, para no confundir palabras comunes
  const questionTitles = formHeaders.slice(9)
  const exact = JSON.stringify(questionTitles) === JSON.stringify(formKeys().map(plainTitle))
  const withName = formHeaders.filter((h) => instrumentName.test(h)).length
  record('K4', '80 preguntas con el texto exacto del catálogo (ASSIST-A con «Sustancia · Texto»), 0 con nombre de instrumento o código',
    `preguntas ${questionTitles.length} · exactas y en orden: ${exact} · con nombre de instrumento: ${withName} · ej. «${questionTitles[16]}», «${questionTitles[40]}»`,
    questionTitles.length === 80 && exact && withName === 0)

  // K5: secciones neutras que conservan el periodo, e introducción provisional.
  const pages = seq.filter((item) => item.kind === 'page' || item.kind === 'header')
  const visibleTexts = [simulated.form.title, simulated.form.description, ...seq.flatMap((item) => [item.title, item.help ?? ''])]
  const namesShown = visibleTexts.filter((text) => instrumentName.test(text))
  const periodsMissing = Object.entries(PERIODS).filter(([, period]) => period && !pages.some((item) => item.help?.includes(`Periodo: ${period}`))).map(([code]) => code)
  const intro = simulated.form.description ?? ''
  const introParts = { departamento: intro.includes('Departamento de Psicología'), quienLee: intro.includes('solo las lee el personal de psicología'), contacto: intro.includes('se pondrá en contacto contigo'), provisional: intro.includes('Texto provisional, pendiente de validación') }
  const parts = [1, 2, 3, 4, 5].filter((n) => pages.some((item) => item.title.startsWith(`Parte ${n} de 5 · `))).length
  record('K5', 'ningún texto visible del formulario nombra un instrumento; secciones "Parte N de 5"; cada sección conserva "Periodo: …" del catálogo; introducción con departamento, quién lee, contacto y nota de texto provisional',
    `textos con nombre de instrumento: ${namesShown.length ? namesShown.slice(0, 2).join(' / ') : 0} · partes ${parts}/5 · periodos faltantes: ${periodsMissing.join(', ') || 'ninguno'} · introducción: ${JSON.stringify(introParts)}`,
    namesShown.length === 0 && parts === 5 && periodsMissing.length === 0 && Object.values(introParts).every(Boolean))

  // ----- CSV principal -----
  const R = {}   // fila de hoja → descripción
  const rowsA = []
  const add = (key, spec) => { rowsA.push(buildRow(spec)); R[key] = rowsA.length + 1 }
  const tsAna1 = stamp(), tsAna2 = stamp(), tsAna3 = stamp()
  add('I1', { ts: tsAna1, number: ANA.number, first: ANA.first, last: ANA.last, second: ANA.second })                       // existente, todo bajo, CRIES sin responder
  add('I2', { ts: stamp(), email: fakeEmail(1), number: fakeNumber(1), first: 'Prueba', last: 'Uno', phq: [0, 0, 0, 0, 0, 0, 0, 0, 1] })
  add('I3', { ts: stamp(), email: fakeEmail(2), number: fakeNumber(2), first: 'Prueba', last: 'Dos', asq: [0, 0, 0, 0, 1], program: 'IINF' })
  add('I8a', { ts: stamp(), number: fakeNumber(3), first: 'Prueba', last: 'Tres' })                                         // nuevo sin correo
  add('I8b', { ts: stamp(), email: fakeEmail(4), number: fakeNumber(4), first: 'Prueba', last: 'Cuatro', program: 'Ingeniería Aeroespacial' })
  add('I9', { ts: stamp(), number: 'I20240006', first: 'Pedro', last: 'Ramírez' })                                         // matrícula de Alex
  add('I10', { ts: stamp(), number: 'I20220002', first: 'Diego', last: 'Martínez', second: 'Ruiz' })                       // baja temporal
  add('I11', { ts: stamp(), email: fakeEmail(5), number: fakeNumber(5), first: 'Prueba', last: 'Cinco', gad: [0, 0, 'A veces mucho', 0, 0, 0, 0] })
  add('I12', { ts: stamp(), email: fakeEmail(6), number: fakeNumber(6), first: 'Prueba', last: 'Seis', phq: [0, null, 0, 0, 0, 0, 0, 0, 3] })
  add('I14', { ts: stamp(), email: fakeEmail(7), number: fakeNumber(7), first: 'Prueba', last: 'Siete', cries: [1, 1, 1, 1, 1, 1, 1, 1] })
  add('I16', { ts: stamp(), email: fakeEmail(8), number: fakeNumber(8), first: 'Prueba', last: 'Ocho', assist: { Tabaco: [0, 4, 0, 0, 0, 0, 0] } })
  const ts15 = stamp()
  add('I15', { ts: ts15, email: fakeEmail(9), number: fakeNumber(9), first: 'Prueba', last: 'Nueve', program: 'ingenieria   INFORMATICA', assist: { Alcohol: [1, 2, 3, 0, 5, 0, 0] } })
  add('I20', { ts: ts15, email: fakeEmail(9), number: fakeNumber(9), first: 'Prueba', last: 'Nueve', assist: { Alcohol: [1, 2, 3, 0, 5, 0, 0] } })
  add('I25a', { ts: stamp(), email: fakeEmail(10), number: fakeNumber(10), first: 'Prueba', last: 'Diez', program: 'Licenciatura en Nada', phq: [0, 0, 0, 0, 0, 0, 0, 0, 2] })
  add('I25b', { ts: stamp(), number: 'I20220002', first: 'Diego', last: 'Martínez', asq: [0, 0, 0, 0, 1] })
  add('I27', { ts: tsAna2, number: ANA.number, first: 'ana sofia', last: '  LOPEZ ', second: 'garcia' })
  add('I6', { ts: tsAna3, number: ANA.number, first: ANA.first, last: ANA.last, gad: [2, 2, 2, 1, 1, 1, 1] })
  add('C3', { ts: stamp(), email: fakeEmail(11), number: fakeNumber(11), first: 'Prueba', last: 'Once', cries: [5, 3, 5, 3, 1, 0, 0, 0], criesE: 'Caso de prueba' })
  add('ILE', { ts: stamp(), email: fakeEmail(12), number: fakeNumber(12), first: 'Prueba', last: 'Doce', phq: [0, 0, 0, 0, 0, 0, 0, 0, 'Tal vez'] })
  const csvA = toCsv(rowsA)

  const snapshot = () => `${count('screening_imports')}/${count('screening_submissions')}/${count('student_assessments')}/${count('students')}`
  const beforePreview = snapshot()
  const preview = await call('POST', '/screening-imports/preview', psi, { file: csvA })
  const p = preview.data
  const row = (key) => p.rows.find((r) => r.row === R[key])
  const inst = (key, code) => row(key)?.instruments.find((i) => i.code === code)
  record('P0', 'vista previa HTTP 200 y NADA guardado', `${msg(preview)} · imports/respuestas/aplicaciones/alumnos ${beforePreview} → ${snapshot()}`, preview.status === 200 && beforePreview === snapshot())

  const show = (r) => r ? `${r.status}${r.studentIsNew ? ' (alumno nuevo)' : ''}${r.errors.length ? ' · ' + r.errors.join(' ') : ''} · ${r.instruments.map((i) => `${i.code}:${i.status}${i.riskLevel ? ' ' + i.riskLevel : ''}${i.error ? ' «' + i.error + '»' : ''}`).join(' | ')}` : 'sin fila'
  const check = (id, expected, ok) => record(id, expected, show(row(id)), ok)
  check('I1', 'New; GAD7, PHQ9A, ASQA, ASSISTA válidos y en nivel bajo; CRIES8 NotAnswered (I13)',
    row('I1')?.status === 'New' && ['GAD7', 'PHQ9A', 'ASQA', 'ASSISTA'].every((c) => inst('I1', c)?.status === 'Valid') && inst('I1', 'CRIES8')?.status === 'NotAnswered' && inst('I1', 'ASSISTA')?.riskLevel === 'Sin uso reportado')
  check('I2', 'New (alumno nuevo); PHQ9A "Sin depresión o mínima" con alerta', row('I2')?.status === 'New' && row('I2').studentIsNew && inst('I2', 'PHQ9A')?.riskLevel === 'Sin depresión o mínima' && inst('I2', 'PHQ9A')?.criticalFlag === true)
  check('I3', 'New (alumno nuevo, carrera por clave IINF); ASQA RiesgoInmediato con alerta', row('I3')?.status === 'New' && inst('I3', 'ASQA')?.riskLevel === 'RiesgoInmediato' && inst('I3', 'ASQA')?.criticalFlag === true)
  check('I8a', 'Error: alumno nuevo sin correo', row('I8a')?.status === 'Error' && row('I8a').errors.some((e) => e.includes('sin correo')))
  check('I8b', 'Error: carrera no está en el catálogo', row('I8b')?.status === 'Error' && row('I8b').errors.some((e) => e.includes('no está en el catálogo')))
  check('I9', 'Error: la matrícula pertenece a otro alumno', row('I9')?.status === 'Error' && row('I9').errors.some((e) => e.includes('pertenece a otro alumno')))
  check('I10', 'Error: alumno no vigente', row('I10')?.status === 'Error' && row('I10').errors.some((e) => e.includes('no está vigente')))
  check('I11', 'New; GAD7 Error «Respuesta no reconocida en GAD-7 · 3: «A veces mucho»»; los demás válidos', row('I11')?.status === 'New' && inst('I11', 'GAD7')?.status === 'Error' && inst('I11', 'GAD7').error.includes('GAD-7 · 3') && inst('I11', 'PHQ9A')?.status === 'Valid')
  check('I12', 'New; PHQ9A Error por respuestas faltantes (PHQ-9A · 2)', row('I12')?.status === 'New' && inst('I12', 'PHQ9A')?.status === 'Error' && inst('I12', 'PHQ9A').error.includes('PHQ-9A · 2'))
  check('I14', 'New; CRIES8 Error «Describe el evento traumático.»', row('I14')?.status === 'New' && inst('I14', 'CRIES8')?.status === 'Error' && inst('I14', 'CRIES8').error === 'Describe el evento traumático.')
  check('I16', 'New; ASSISTA Error: respuesta incoherente con P1 = No', row('I16')?.status === 'New' && inst('I16', 'ASSISTA')?.status === 'Error' && inst('I16', 'ASSISTA').error.includes('incoherente'))
  check('I15', 'New; ASSISTA válido (Tabaco P1 = No con P2–P7 "Nunca" descartadas; Alcohol 10 Bajo); general Bajo', row('I15')?.status === 'New' && inst('I15', 'ASSISTA')?.status === 'Valid' && inst('I15', 'ASSISTA')?.riskLevel === 'Bajo')
  check('I20', 'Error: fila duplicada en el archivo', row('I20')?.status === 'Error' && row('I20').errors.some((e) => e.includes('Fila duplicada en el archivo')))
  check('I25a', 'Error (carrera) — y su alerta va arriba', row('I25a')?.status === 'Error')
  check('I25b', 'Error (baja) — y su alerta va arriba', row('I25b')?.status === 'Error')
  check('I27', 'New: empareja con Ana aunque el nombre venga sin acentos, en otras mayúsculas y con espacios', row('I27')?.status === 'New' && !row('I27').studentIsNew && row('I27').errors.length === 0)
  check('I6', 'New: segunda respuesta de Ana (otra marca temporal); GAD7 Moderada', row('I6')?.status === 'New' && inst('I6', 'GAD7')?.riskLevel === 'Moderada')
  check('C3', 'New; CRIES8 válido, Alto riesgo de Estrés Postraumático (17)', row('C3')?.status === 'New' && inst('C3', 'CRIES8')?.totalScore === 17)
  check('ILE', 'New; PHQ9A Error (respuesta no reconocida) — y alerta "ilegible" arriba', row('ILE')?.status === 'New' && inst('ILE', 'PHQ9A')?.status === 'Error')

  const crit = p.criticalAlerts.map((a) => `fila ${a.row} ${a.instrumentCode} ${a.inErrorRow ? '(rechazada: ' + a.rejectionReason + ')' : '(válida)'}`)
  const expectedCritRows = ['I2', 'I3', 'I12', 'I25a', 'I25b', 'ILE'].map((k) => R[k])
  record('I12+I25', `"Revisar de inmediato" con las filas ${expectedCritRows.join(', ')} (I2, I3, I12, I25a, I25b, ILE), en orden y aunque estén rechazadas`,
    crit.join(' · '), JSON.stringify(p.criticalAlerts.map((a) => a.row)) === JSON.stringify(expectedCritRows)
      && p.criticalAlerts.find((a) => a.row === R.I25a)?.inErrorRow && p.criticalAlerts.find((a) => a.row === R.I25a).rejectionReason.includes('carrera')
      && p.criticalAlerts.find((a) => a.row === R.I25b)?.rejectionReason.includes('no está vigente')
      && p.criticalAlerts.find((a) => a.row === R.ILE)?.details.includes('ilegible'))
  record('P1', 'contadores: 19 filas · 12 nuevas · 0 ya importadas · 7 con error · 9 alumnos nuevos', `total ${p.totalRows} · nuevas ${p.newRows} · ya importadas ${p.duplicateRows} · con error ${p.errorRows} · alumnos nuevos ${p.newStudents}`,
    p.totalRows === rowsA.length && p.newRows === 12 && p.duplicateRows === 0 && p.errorRows === 7 && p.newStudents === 9)

  // ----- Confirmar -----
  const usersBefore = count('users')
  const confirmA = await call('POST', '/screening-imports', psi, { file: csvA })
  if (confirmA.data?.importId) importIds.add(confirmA.data.importId)
  const importedA = confirmA.data?.importId
  const subs = importedA ? count('screening_submissions', `import_id = '${importedA}'`) : 0
  const created = count('students', OURS_SQL)
  const sourceOk = importedA ? psql(`SELECT count(*) FILTER (WHERE a.source = 'Import' AND a.psychologist_id = '20000000-0000-4000-8000-000000000007' AND a.applied_at = s.submitted_at) || '/' || count(*) FROM student_assessments a JOIN screening_submissions s ON s.id = a.submission_id WHERE s.import_id = '${importedA}'`) : '0/0'
  record('I7', 'HTTP 201; 12 respuestas; 9 alumnos nuevos sin cuenta de usuario; aplicaciones source=Import, psicólogo que importó y applied_at = marca temporal',
    `${msg(confirmA)} · respuestas ${subs} · alumnos ficticios creados ${created} · cuentas nuevas ${count('users') - usersBefore} · aplicaciones correctas ${sourceOk}`,
    confirmA.status === 201 && subs === 12 && created === 9 && count('users') === usersBefore && sourceOk.split('/')[0] === sourceOk.split('/')[1])
  record('R0', 'resumen con "Revisar de inmediato" primero y enlace a la aplicación en las válidas',
    `${confirmA.data?.criticalAlerts?.length} alertas · con assessmentId: ${confirmA.data?.criticalAlerts?.filter((a) => a.assessmentId).map((a) => 'fila ' + a.row).join(', ')}`,
    confirmA.data?.criticalAlerts?.length === 6 && confirmA.data.criticalAlerts.filter((a) => a.assessmentId).map((a) => a.row).join() === [R.I2, R.I3].join())

  // ----- Reimportar el mismo archivo -----
  const snap2 = snapshot()
  const again = await call('POST', '/screening-imports/preview', psi, { file: csvA })
  const againConfirm = await call('POST', '/screening-imports', psi, { file: csvA })
  record('I4', 'mismo archivo: 0 nuevas, 13 ya importadas (incluye la gemela de la fila duplicada, cuya clave ya existe), confirmación HTTP 200 sin importId y nada guardado; sin alertas repetidas de las ya importadas',
    `vista previa: nuevas ${again.data.newRows}, ya importadas ${again.data.duplicateRows}, alertas ${again.data.criticalAlerts.map((a) => 'fila ' + a.row).join(', ')} · confirmar ${msg(againConfirm)} importId ${againConfirm.data?.importId} · ${snap2} → ${snapshot()}`,
    again.data.newRows === 0 && again.data.duplicateRows === 13 && againConfirm.status === 200 && againConfirm.data.importId === null && snap2 === snapshot()
      && JSON.stringify(again.data.criticalAlerts.map((a) => a.row)) === JSON.stringify([R.I25a, R.I25b]))

  // ----- Archivo completo con 2 respuestas nuevas al final -----
  const rowsB = [...rowsA,
    buildRow({ ts: stamp(), number: ANA.number, first: ANA.first, last: ANA.last, phq: [1, 1, 1, 1, 1, 0, 0, 0, 0] }),
    buildRow({ ts: stamp(), email: fakeEmail(1), number: fakeNumber(1), first: 'Prueba', last: 'Uno' })]
  const confirmB = await call('POST', '/screening-imports', psi, { file: toCsv(rowsB) })
  if (confirmB.data?.importId) importIds.add(confirmB.data.importId)
  record('I5', 'archivo completo + 2 filas al final: solo esas 2 son nuevas (HTTP 201)',
    `${msg(confirmB)} · nuevas ${confirmB.data?.newRows} · ya importadas ${confirmB.data?.duplicateRows} · filas nuevas: ${confirmB.data?.rows.filter((r) => r.status === 'New').map((r) => r.row).join(', ')}`,
    confirmB.status === 201 && confirmB.data.newRows === 2 && confirmB.data.rows.filter((r) => r.status === 'New').map((r) => r.row).join() === [rowsA.length + 2, rowsA.length + 3].join())

  // ----- Texto de pregunta alterado (formato sin prefijo): se reconoce por posición, con aviso -----
  const ALTERED = 'Preocuparse por muchas cosas distintas'
  const altered = HEADERS.map((h) => (h === headerFor('GAD7-3') ? ALTERED : h))
  const rowAltered = buildRow({ ts: stamp(), email: fakeEmail(13), number: fakeNumber(13), first: 'Prueba', last: 'Trece' })
  rowAltered[ALTERED] = rowAltered[headerFor('GAD7-3')]
  const alteredPreview = await call('POST', '/screening-imports/preview', psi, { file: toCsv([rowAltered], { headers: altered }) })
  const alteredWarning = alteredPreview.data?.fileWarnings?.find((w) => w.includes('GAD-7 · 3'))
  record('I17', 'texto de GAD-7 · 3 alterado (sin prefijo): HTTP 200, se reconoce por posición con aviso, y la fila sí se procesa',
    `${msg(alteredPreview)} · aviso: «${alteredWarning}» · fila ${alteredPreview.data?.rows?.[0]?.status}, GAD7 ${alteredPreview.data?.rows?.[0]?.instruments.find((i) => i.code === 'GAD7')?.status}`,
    alteredPreview.status === 200 && alteredWarning?.includes('posición') && alteredPreview.data.rows[0].status === 'New'
      && alteredPreview.data.rows[0].instruments.find((i) => i.code === 'GAD7').status === 'Valid')

  // ----- Archivo rechazado completo -----
  const noNumber = await call('POST', '/screening-imports/preview', psi, { file: toCsv([rowAltered], { headers: HEADERS.filter((h) => h !== 'Matrícula') }) })
  record('I18', 'sin la columna Matrícula: HTTP 400', msg(noNumber), noNumber.status === 400 && noNumber.data.message.includes('Matrícula'))
  const big = Buffer.alloc(6 * 1024 * 1024 - 2048, 'a')
  const tooBig = await call('POST', '/screening-imports/preview', psi, { file: big })
  record('I19a', 'archivo de ~6 MB: HTTP 413', msg(tooBig), tooBig.status === 413)
  const many = toCsv(Array.from({ length: 5001 }, (_, i) => ({ 'Marca temporal': stamp(1000 + i), 'Matrícula': 'X' })))
  const tooMany = await call('POST', '/screening-imports/preview', psi, { file: many })
  record('I19b', '5 001 filas: HTTP 400', msg(tooMany), tooMany.status === 400 && tooMany.data.message.includes('5000'))
  const notCsv = await call('POST', '/screening-imports/preview', psi, { file: csvA, fileName: 'respuestas.xlsx' })
  record('I19c', 'extensión distinta de .csv: HTTP 400', msg(notCsv), notCsv.status === 400)

  // ----- CSV "difícil": comas, comillas y saltos de línea dentro de campos, BOM y CRLF -----
  const trickyEvent = 'Accidente, en la carretera; mi papá dijo "ya pasó"\ny luego\r\nnos fuimos'
  const trickyRow = buildRow({ ts: stamp(), email: fakeEmail(14), number: fakeNumber(14), first: 'Prueba, con coma', last: 'O"Quote', second: 'Línea', cries: [5, 3, 5, 3, 1, 0, 0, 0], criesE: trickyEvent })
  const tricky = toCsv([trickyRow], { bom: true, crlf: true, quoteAll: true })
  const plain = toCsv([{ ...trickyRow, 'Matrícula': fakeNumber(15), 'Dirección de correo electrónico': fakeEmail(15), 'Marca temporal': stamp(), [headerFor('CRIES8-E')]: 'Caso simple' }])
  const trickyPreview = await call('POST', '/screening-imports/preview', psi, { file: tricky })
  const plainPreview = await call('POST', '/screening-imports/preview', psi, { file: plain })
  const sig = (r) => r?.instruments.map((i) => `${i.code}:${i.status}:${i.totalScore ?? ''}:${i.riskLevel ?? ''}`).join('|')
  const trickyConfirm = await call('POST', '/screening-imports', psi, { file: tricky })
  if (trickyConfirm.data?.importId) importIds.add(trickyConfirm.data.importId)
  const storedEvent = trickyConfirm.data?.importId ? psql(`SELECT a.traumatic_event FROM student_assessments a JOIN screening_submissions s ON s.id = a.submission_id WHERE s.import_id = '${trickyConfirm.data.importId}' AND a.traumatic_event IS NOT NULL`) : null
  const storedName = psql(`SELECT p.first_name || '|' || p.last_name FROM people p JOIN students s ON s.person_id = p.id WHERE s.student_number = '${fakeNumber(14)}'`)
  record('I26', 'BOM + CRLF + todo entre comillas + comas, comillas y saltos de línea dentro de campos: se lee igual que la versión sencilla y el texto se guarda intacto',
    `filas: difícil ${trickyPreview.data?.rows?.length}, sencilla ${plainPreview.data?.rows?.length} · instrumentos iguales: ${sig(trickyPreview.data?.rows?.[0]) === sig(plainPreview.data?.rows?.[0])} · nombre guardado «${storedName}» · evento intacto: ${storedEvent === trickyEvent.replace(/\r\n/g, '\n').trim() || storedEvent === trickyEvent}`,
    trickyPreview.status === 200 && trickyPreview.data.rows.length === 1 && sig(trickyPreview.data.rows[0]) === sig(plainPreview.data.rows[0])
      && trickyPreview.data.rows[0].status === 'New' && storedName === 'Prueba, con coma|O"Quote' && (storedEvent === trickyEvent || storedEvent === trickyEvent.replace(/\r\n/g, '\n')))

  // ----- Formato anterior de títulos (exportaciones viejas) -----
  // Mismas respuestas con el formato nuevo y con el anterior: deben dar exactamente el mismo resultado.
  const legacyHeaders = HEADERS.map(toLegacy)
  const sameRows = [
    buildRow({ ts: stamp(), email: fakeEmail(16), number: fakeNumber(16), first: 'Prueba', last: 'Dieciséis', gad: [0, 1, 2, 3, 0, 1, 2], gadF: 'Algo', phq: [1, 1, 1, 1, 1, 1, 0, 0, 2], cries: [5, 3, 5, 3, 1, 0, 0, 0], criesE: 'Caso de prueba', assist: { Tabaco: [1, 2, 0, 0, 0, 0, 0], Alcohol: [1, 6, 6, 6, 8, 3, 6] } }),
  ]
  const asLegacy = (row) => renameRow(row, toLegacy)
  const newPreview = await call('POST', '/screening-imports/preview', psi, { file: toCsv(sameRows) })
  const oldPreview = await call('POST', '/screening-imports/preview', psi, { file: toCsv(sameRows.map(asLegacy), { headers: legacyHeaders }) })
  const sigAll = (r) => r?.instruments.map((i) => `${i.code}:${i.status}:${i.totalScore ?? ''}:${i.riskLevel ?? ''}:${i.criticalFlag}`).join('|')
  record('I28a', 'mismas respuestas con títulos del formato ANTERIOR ("GAD7-1.", "ASSISTA-P2. … [Alcohol]"): mismo resultado que con el formato nuevo y sin avisos',
    `títulos en formato anterior: ${legacyHeaders.filter((h) => /^(GAD7|PHQ9A|CRIES8|ASQA|ASSISTA)-/.test(h)).length} de 80 (ej. «${legacyHeaders.find((h) => h.startsWith('ASSISTA-P5.'))}») · nuevo: ${sigAll(newPreview.data?.rows?.[0])} · anterior: ${sigAll(oldPreview.data?.rows?.[0])} · avisos ${oldPreview.data?.fileWarnings?.length}`,
    legacyHeaders.filter((h) => /^(GAD7|PHQ9A|CRIES8|ASQA|ASSISTA)-/.test(h)).length === 80
      && newPreview.status === 200 && oldPreview.status === 200 && sigAll(newPreview.data.rows[0]) === sigAll(oldPreview.data.rows[0])
      && oldPreview.data.rows[0].status === 'New' && oldPreview.data.fileWarnings.length === 0 && oldPreview.data.criticalAlerts.length === 1)

  // Exportación vieja "real": títulos del formato anterior con los TEXTOS de antes (P3–P5 sin periodo)
  // y las opciones de P6/P7 sin coma ("Sí antes"). Se importa igual; solo avisa que el texto no coincide.
  // Solo P3–P5 cambiaron de texto; P2 ya decía "(últimos 3 meses)" desde el principio.
  const stripPeriod = (h) => (/^ASSISTA-P[345]\./.test(h) ? h.replace(' (últimos 3 meses) [', ' [') : h)
  const oldTexts = legacyHeaders.map(stripPeriod)
  const oldRow = asLegacy(buildRow({ ts: stamp(), email: fakeEmail(17), number: fakeNumber(17), first: 'Prueba', last: 'Diecisiete', assist: { Tabaco: [1, 2, 3, 0, 5, 0, 0], Alcohol: [1, 2, 0, 0, 0, 'Sí antes', 'Sí últimos 3 meses'] } }))
  const oldRowRenamed = Object.fromEntries(Object.entries(oldRow).map(([key, value]) => [stripPeriod(key), value]))
  const oldExport = await call('POST', '/screening-imports/preview', psi, { file: toCsv([oldRowRenamed], { headers: oldTexts }) })
  const assistOld = oldExport.data?.rows?.[0]?.instruments.find((i) => i.code === 'ASSISTA')
  const textWarnings = oldExport.data?.fileWarnings?.filter((w) => w.includes('no coincide con el texto')).length
  record('I28b', 'exportación vieja (P3–P5 sin periodo, opciones "Sí antes" sin coma): se importa; ASSIST-A válido y general Moderado (Tabaco 10, Alcohol 2+3+6=11); 21 avisos de texto (P3–P5 × 7)',
    `${msg(oldExport)} · fila ${oldExport.data?.rows?.[0]?.status} · ASSIST-A ${assistOld?.status} ${assistOld?.riskLevel} · avisos de texto ${textWarnings}`,
    oldExport.status === 200 && oldExport.data.rows[0].status === 'New' && assistOld?.status === 'Valid' && assistOld.riskLevel === 'Moderado' && textWarnings === 21)

  // Formato con prefijo legible (formulario del 26/nov/2026): mismo resultado que sin prefijos.
  const prefixedHeaders = HEADERS.map(toPrefixed)
  const prefixedPreview = await call('POST', '/screening-imports/preview', psi, { file: toCsv(sameRows.map((row) => renameRow(row, toPrefixed)), { headers: prefixedHeaders }) })
  record('I28c', 'mismas respuestas con títulos con prefijo legible ("PHQ-9A · 1."): mismo resultado que sin prefijos y sin avisos',
    `títulos con prefijo: ${prefixedHeaders.filter((h) => / · \d+\. | · Pregunta funcional\. | · Evento\. /.test(h)).length} de 80 · sin prefijo: ${sigAll(newPreview.data?.rows?.[0])} · con prefijo: ${sigAll(prefixedPreview.data?.rows?.[0])} · avisos ${prefixedPreview.data?.fileWarnings?.length}`,
    prefixedHeaders.filter((h) => / · \d+\. | · Pregunta funcional\. | · Evento\. /.test(h)).length === 80
      && prefixedPreview.status === 200 && sigAll(prefixedPreview.data.rows[0]) === sigAll(newPreview.data.rows[0]) && prefixedPreview.data.fileWarnings.length === 0)

  // ----- Formato sin prefijos: casos de reconocimiento por texto y por posición -----
  const fileWarnings = (r) => r.data?.fileWarnings ?? []
  // I29a: columnas en otro orden (GAD-7 al revés; Alcohol antes que Tabaco). Se reconocen por texto: sin avisos.
  const gadKeys = range(7).map((n) => headerFor(`GAD7-${n}`))
  const tabaco = range(7).map((n) => assistHeader(n, 'Tabaco')), alcohol = range(7).map((n) => assistHeader(n, 'Alcohol'))
  const reordered = [...HEADERS.slice(0, 9), ...[...gadKeys].reverse(), ...HEADERS.slice(16).filter((h) => !tabaco.includes(h) && !alcohol.includes(h)), ...alcohol, ...tabaco]
  const reorderedPreview = await call('POST', '/screening-imports/preview', psi, { file: toCsv(sameRows, { headers: reordered }) })
  record('I29a', 'sin prefijos y con columnas en otro orden (GAD-7 al revés, Alcohol antes que Tabaco): mismo resultado y sin avisos',
    `${reordered.length} columnas, mismas que la plantilla: ${JSON.stringify([...reordered].sort()) === JSON.stringify([...HEADERS].sort())} · resultado: ${sigAll(reorderedPreview.data?.rows?.[0])} · avisos ${fileWarnings(reorderedPreview).length}`,
    JSON.stringify([...reordered].sort()) === JSON.stringify([...HEADERS].sort()) && reorderedPreview.status === 200
      && sigAll(reorderedPreview.data.rows[0]) === sigAll(newPreview.data.rows[0]) && fileWarnings(reorderedPreview).length === 0)

  // I29b: el texto del ítem crítico PHQ-9A · 9 editado en Google Forms. Por posición se LEE (la alerta no se pierde),
  // pero es un error que bloquea: confirmar da 400 y no se guarda nada.
  const blocking = (r) => r.data?.blockingErrors ?? []
  const EDITED_9 = 'Pensamientos de que estarías mejor muerto(a) o de lastimarte'
  const headers9 = HEADERS.map((h) => (h === headerFor('PHQ9A-9') ? EDITED_9 : h))
  const row9 = buildRow({ ts: stamp(), email: fakeEmail(18), number: fakeNumber(18), first: 'Prueba', last: 'Dieciocho', phq: [0, 0, 0, 0, 0, 0, 0, 0, 2] })
  row9[EDITED_9] = row9[headerFor('PHQ9A-9')]
  const csv9 = toCsv([row9], { headers: headers9 })
  const preview9 = await call('POST', '/screening-imports/preview', psi, { file: csv9 })
  const error9 = blocking(preview9).find((w) => w.includes('PHQ-9A · 9'))
  const before9 = snapshot()
  const confirm9 = await call('POST', '/screening-imports', psi, { file: csv9 })
  if (confirm9.data?.importId) importIds.add(confirm9.data.importId)
  record('I29b', 'texto de PHQ-9A · 9 editado (sin prefijo): ERROR QUE BLOQUEA con "PHQ-9A · 9" (no solo aviso); la alerta crítica SIGUE en la vista previa; confirmar da 400 y no se guarda nada',
    `error: «${error9}» · alertas: ${preview9.data?.criticalAlerts?.map((a) => `${a.instrumentCode} «${a.answer}»`).join(', ')} · confirmar ${msg(confirm9)} · ${before9} → ${snapshot()}`,
    preview9.status === 200 && error9?.includes('no se adivina') && !fileWarnings(preview9).some((w) => w.includes('PHQ-9A · 9'))
      && preview9.data.criticalAlerts.length === 1 && preview9.data.criticalAlerts[0].instrumentCode === 'PHQ9A'
      && confirm9.status === 400 && confirm9.data.message.includes('PHQ-9A · 9') && before9 === snapshot())

  // I29c: falta la columna de GAD-7 · 2 y el texto de GAD-7 · 3 está editado: no se adivina.
  const headersC = HEADERS.filter((h) => h !== headerFor('GAD7-2')).map((h) => (h === headerFor('GAD7-3') ? ALTERED : h))
  const rowC = buildRow({ ts: stamp(), email: fakeEmail(19), number: fakeNumber(19), first: 'Prueba', last: 'Diecinueve' })
  rowC[ALTERED] = rowC[headerFor('GAD7-3')]
  const previewC = await call('POST', '/screening-imports/preview', psi, { file: toCsv([rowC], { headers: headersC }) })
  const gadWarning = fileWarnings(previewC).find((w) => w.includes('no se procesará'))
  const ignoredWarning = fileWarnings(previewC).find((w) => w.includes('Se ignoraron'))
  const codesC = previewC.data?.rows?.[0]?.instruments.map((i) => `${i.code}:${i.status}`).join(' | ')
  record('I29c', 'sin GAD-7 · 2 y con GAD-7 · 3 editado: no se deduce por posición (falta una y sobra otra); columna ignorada y GAD-7 no se procesa, con avisos; los demás sí',
    `avisos: «${gadWarning}» · «${ignoredWarning}» · fila ${previewC.data?.rows?.[0]?.status}: ${codesC}`,
    previewC.status === 200 && gadWarning?.includes('GAD-7 · 2') && gadWarning.includes('GAD-7 · 3') && ignoredWarning?.includes(ALTERED)
      && !fileWarnings(previewC).some((w) => w.includes('posición')) && previewC.data.rows[0].status === 'New'
      && !previewC.data.rows[0].instruments.some((i) => i.code === 'GAD7') && previewC.data.rows[0].instruments.find((i) => i.code === 'PHQ9A')?.status === 'Valid')

  // I29d: la P1 de Tabaco sin sustancia: su texto coincide con 7 preguntas; se resuelve por posición.
  const bareP1 = TEXTS.ASSISTA[1]
  const headersD = HEADERS.map((h) => (h === assistHeader(1, 'Tabaco') ? bareP1 : h))
  const rowD = buildRow({ ts: stamp(), email: fakeEmail(20), number: fakeNumber(20), first: 'Prueba', last: 'Veinte', assist: { Tabaco: [1, 2, 3, 0, 5, 0, 0] } })
  rowD[bareP1] = rowD[assistHeader(1, 'Tabaco')]
  const previewD = await call('POST', '/screening-imports/preview', psi, { file: toCsv([rowD], { headers: headersD }) })
  const warningD = fileWarnings(previewD).find((w) => w.includes('posición'))
  const assistD = previewD.data?.rows?.[0]?.instruments.find((i) => i.code === 'ASSISTA')
  record('I29d', `P1 de Tabaco sin sustancia («${bareP1}»): ambigua por texto; se reconoce por posición como ASSIST-A · Tabaco · 1, con aviso; ASSIST-A válido (Tabaco 10, Moderado)`,
    `aviso: «${warningD}» · ASSIST-A ${assistD?.status} ${assistD?.riskLevel ?? ''}`,
    previewD.status === 200 && warningD?.includes('ASSIST-A · Tabaco · 1') && warningD.includes('coincide con varias preguntas') && fileWarnings(previewD).length === 1 && assistD?.status === 'Valid' && assistD.riskLevel === 'Moderado')

  // ----- Columnas sin reconocer en PHQ-9A o ASQ-A: error que bloquea -----
  // I30a: texto de ASQ-A · 5 editado.
  const EDITED_ASQ5 = 'Ahora mismo, ¿piensas en lastimarte o en quitarte la vida?'
  const headersA5 = HEADERS.map((h) => (h === headerFor('ASQA-5') ? EDITED_ASQ5 : h))
  const rowA5 = buildRow({ ts: stamp(), email: fakeEmail(21), number: fakeNumber(21), first: 'Prueba', last: 'Veintiuno', asq: [0, 0, 0, 0, 1] })
  rowA5[EDITED_ASQ5] = rowA5[headerFor('ASQA-5')]
  const csvA5 = toCsv([rowA5], { headers: headersA5 })
  const previewA5 = await call('POST', '/screening-imports/preview', psi, { file: csvA5 })
  const beforeA5 = snapshot()
  const confirmA5 = await call('POST', '/screening-imports', psi, { file: csvA5 })
  if (confirmA5.data?.importId) importIds.add(confirmA5.data.importId)
  record('I30a', 'texto de ASQ-A · 5 editado: error que bloquea con "ASQ-A · 5"; la alerta crítica sigue en la vista previa; confirmar da 400 y no se guarda nada',
    `errores: ${blocking(previewA5).map((w) => `«${w.slice(0, 120)}…»`).join(' ')} · alertas: ${previewA5.data?.criticalAlerts?.map((a) => a.instrumentCode).join(', ')} · confirmar ${msg(confirmA5)} · ${beforeA5} → ${snapshot()}`,
    previewA5.status === 200 && blocking(previewA5).length === 1 && blocking(previewA5)[0].includes('ASQ-A · 5')
      && previewA5.data.criticalAlerts.some((a) => a.instrumentCode === 'ASQA') && confirmA5.status === 400 && beforeA5 === snapshot())

  // I30b: falta la columna de PHQ-9A · 9 (la crítica) y PHQ-9A · 8 está editado: no se deduce, PHQ-9A queda incompleto.
  const EDITED_8 = 'Moverte o hablar muy despacio'
  const headersB = HEADERS.filter((h) => h !== headerFor('PHQ9A-9')).map((h) => (h === headerFor('PHQ9A-8') ? EDITED_8 : h))
  const rowB = buildRow({ ts: stamp(), email: fakeEmail(22), number: fakeNumber(22), first: 'Prueba', last: 'Veintidós' })
  rowB[EDITED_8] = rowB[headerFor('PHQ9A-8')]
  const csvB = toCsv([rowB], { headers: headersB })
  const previewB = await call('POST', '/screening-imports/preview', psi, { file: csvB })
  const confirmB30 = await call('POST', '/screening-imports', psi, { file: csvB })
  if (confirmB30.data?.importId) importIds.add(confirmB30.data.importId)
  record('I30b', 'sin PHQ-9A · 9 y con PHQ-9A · 8 editado: error que bloquea (faltan PHQ-9A · 8 y PHQ-9A · 9, con la columna sin reconocer); confirmar da 400',
    `errores: ${blocking(previewB).map((w) => `«${w}»`).join(' ')} · confirmar ${msg(confirmB30)}`,
    previewB.status === 200 && blocking(previewB).length === 1 && blocking(previewB)[0].includes('PHQ-9A · 8') && blocking(previewB)[0].includes('PHQ-9A · 9')
      && blocking(previewB)[0].includes(EDITED_8) && confirmB30.status === 400)

  // I30c: todos los títulos de PHQ-9A editados: ninguna columna de PHQ-9A se reconoce, pero ocupan su lugar.
  const phqHeaders = range(9).map((n) => headerFor(`PHQ9A-${n}`))
  const headersCc = HEADERS.map((h) => (phqHeaders.includes(h) ? `Pregunta ${phqHeaders.indexOf(h) + 1} editada` : h))
  const rowCc = renameRow(buildRow({ ts: stamp(), email: fakeEmail(23), number: fakeNumber(23), first: 'Prueba', last: 'Veintitrés', phq: [0, 0, 0, 0, 0, 0, 0, 0, 3] }),
    (h) => (phqHeaders.includes(h) ? `Pregunta ${phqHeaders.indexOf(h) + 1} editada` : h))
  const previewCc = await call('POST', '/screening-imports/preview', psi, { file: toCsv([rowCc], { headers: headersCc }) })
  record('I30c', 'todos los títulos de PHQ-9A editados: error que bloquea (las columnas sin reconocer ocupan el lugar de PHQ-9A), no solo "no está en el archivo"',
    `errores: ${blocking(previewCc).map((w) => `«${w.slice(0, 160)}…»`).join(' ')} · aviso "no está en el archivo": ${fileWarnings(previewCc).some((w) => w.startsWith('PHQ-9A') && w.includes('no está en el archivo'))}`,
    previewCc.status === 200 && blocking(previewCc).length === 1 && blocking(previewCc)[0].includes('Pregunta 9 editada')
      && !fileWarnings(previewCc).some((w) => w.startsWith('PHQ-9A') && w.includes('no está en el archivo')))

  // I30d: columnas sin reconocer solo en otros instrumentos (GAD-7, ASSIST-A): siguen siendo avisos.
  const nonCritical = [['I17', alteredPreview], ['I29c', previewC], ['I29d', previewD]]
  record('I30d', 'columnas sin reconocer solo en GAD-7 o ASSIST-A (I17, I29c, I29d): 0 errores que bloquean, solo avisos',
    nonCritical.map(([id, r]) => `${id}: ${blocking(r).length} errores, ${fileWarnings(r).length} avisos`).join(' · '),
    nonCritical.every(([, r]) => r.status === 200 && Array.isArray(r.data.blockingErrors) && r.data.blockingErrors.length === 0 && r.data.fileWarnings.length > 0))

  // ----- Roles y sesión -----
  const endpoints = (cookie) => [
    () => call('GET', '/screening-imports/template', cookie),
    () => call('POST', '/screening-imports/preview', cookie, { file: csvA }),
    () => call('POST', '/screening-imports', cookie, { file: csvA }),
    () => call('GET', '/screening-imports', cookie),
    () => call('GET', '/screenings/students', cookie),
    () => call('GET', `/screenings/students/${'20000000-0000-4000-8000-000000000001'}`, cookie),
  ]
  for (const [id, who, status] of [['I21a', 'alumno', 403], ['I21b', 'admin', 403], ['I21c', null, 401]]) {
    const cookie = who ? await login(who) : null
    const statuses = []
    for (const run of endpoints(cookie)) statuses.push((await run()).status)
    record(id, `${who ?? 'sin sesión'}: HTTP ${status} en los 6 endpoints`, statuses.join(', '), statuses.every((s) => s === status))
  }

  // ----- Lista, filtros, orden, paginación y detalle -----
  const list = (qs) => call('GET', `/screenings/students?${qs}`, psi)
  const all = await list('limit=50')
  const ours = all.data.items.filter((i) => isOurs(i.studentNumber) || i.studentNumber === ANA.number)
  record('I22a', 'lista: un alumno por fila (11 tamizados: Ana + 10 ficticios), lo más reciente primero; Ana con 4 respuestas',
    `HTTP ${all.status} · total ${all.data.total} · ordenada ${isSortedDesc(all.data.items.map((i) => i.lastSubmittedAt))} · Ana: ${all.data.items.find((i) => i.studentNumber === ANA.number)?.submissionsCount} respuestas`,
    all.status === 200 && isSortedDesc(all.data.items.map((i) => i.lastSubmittedAt)) && all.data.items.find((i) => i.studentNumber === ANA.number)?.submissionsCount === 4 && ours.length === 11)
  const critical = await list('critical=true&limit=50')
  const critNumbers = critical.data.items.map((i) => i.studentNumber).filter(isOurs).sort()
  record('I22b', `critical=true: ${fakeNumber(1)} (alerta en el historial) y ${fakeNumber(2)} (en la última)`,
    `${critNumbers.join(', ')} · ${fakeNumber(1)}: última ${critical.data.items.find((i) => i.studentNumber === fakeNumber(1))?.latestCritical}, historial ${critical.data.items.find((i) => i.studentNumber === fakeNumber(1))?.historyCritical}`,
    JSON.stringify(critNumbers) === JSON.stringify([fakeNumber(1), fakeNumber(2)]) && critical.data.items.find((i) => i.studentNumber === fakeNumber(1)).latestCritical === false
      && critical.data.items.find((i) => i.studentNumber === fakeNumber(1)).historyCritical === true)
  const byLevel = await list(`instrument=GAD7&level=${encodeURIComponent('Moderada')}&limit=50`)
  record('I22c', 'instrument=GAD7&level=Moderada: ninguno de los nuestros (la última de Ana ya no tiene GAD7 Moderada)',
    `HTTP ${byLevel.status} · nuestros: ${byLevel.data.items.filter((i) => isOurs(i.studentNumber) || i.studentNumber === ANA.number).length}`,
    byLevel.status === 200 && byLevel.data.items.filter((i) => isOurs(i.studentNumber) || i.studentNumber === ANA.number).length === 0)
  const byPhq = await list(`instrument=PHQ9A&level=${encodeURIComponent('Depresión leve')}&limit=50`)
  record('I22d', 'instrument=PHQ9A&level=Depresión leve: Ana (su última respuesta, del archivo B)',
    byPhq.data.items.map((i) => i.studentNumber).join(', '), byPhq.data.items.some((i) => i.studentNumber === ANA.number))
  const last = await list('lastImport=true&limit=50')
  record('I22e', 'lastImport=true: solo el alumno de mi última importación (el CSV difícil)',
    last.data.items.map((i) => i.studentNumber).join(', '), last.data.items.length === 1 && last.data.items[0].studentNumber === fakeNumber(14))
  const search = await list(`q=${encodeURIComponent('ana sofia')}&limit=10`)
  record('I22f', 'q=ana sofia (sin acento): encuentra a Ana', search.data.items.map((i) => i.name).join(', '), search.data.items.some((i) => i.studentNumber === ANA.number))
  const first10 = await list('limit=10&page=1'), second10 = await list('limit=10&page=2')
  const overlap = first10.data.items.filter((a) => second10.data.items.some((b) => b.studentId === a.studentId)).length
  record('I22g', 'paginación: página 1 con 10, página 2 con el resto, sin repetir; mismo total',
    `p1 ${first10.data.items.length} · p2 ${second10.data.items.length} · repetidos ${overlap} · total ${first10.data.total}/${second10.data.total}`,
    first10.data.items.length === 10 && second10.data.items.length === Math.min(10, first10.data.total - 10) && overlap === 0 && first10.data.total === second10.data.total)
  const byCritical = await list('sort=critical&limit=50')
  const flags = byCritical.data.items.map((i) => i.latestCritical)
  record('I22h', 'sort=critical: primero los que tienen alerta en la última respuesta', flags.slice(0, 6).join(','), flags.indexOf(false) === -1 || flags.slice(flags.indexOf(false)).every((f) => f === false))
  const day = stamp(0).slice(0, 10).split('/').reverse().join('-')
  const byDate = await list(`from=2025-01-01&to=2025-12-31&limit=50`)
  record('I22i', 'from/to dentro de 2025: incluye a nuestros alumnos ficticios', `${byDate.data.items.filter((i) => isOurs(i.studentNumber)).length} nuestros`, byDate.data.items.filter((i) => isOurs(i.studentNumber)).length >= 10)
  const badFilter = await list('level=Grave')
  record('I22j', 'level sin instrument: HTTP 400', msg(badFilter), badFilter.status === 400)
  void day

  const detail = await call('GET', '/screenings/students/20000000-0000-4000-8000-000000000001', psi)
  record('I6b', 'detalle de Ana: 4 respuestas de la más reciente a la más vieja, cada una con sus aplicaciones',
    `HTTP ${detail.status} · ${detail.data.submissions.length} respuestas · ordenadas ${isSortedDesc(detail.data.submissions.map((s) => s.submittedAt))} · aplicaciones por respuesta ${detail.data.submissions.map((s) => s.instruments.length).join('/')}`,
    detail.status === 200 && detail.data.submissions.length === 4 && isSortedDesc(detail.data.submissions.map((s) => s.submittedAt)))

  // ----- Visibilidad (decisión 17) y Fase 3 intacta -----
  const importedId = confirmA.data.criticalAlerts.find((a) => a.row === R.I2).assessmentId
  const asOther = await call('GET', `/assessments/${importedId}`, psi2)
  record('V1', 'una aplicación IMPORTADA la ve otro psicólogo (psicologo2) con origen y semestre',
    `${msg(asOther)} · source ${asOther.data?.source} · semestre ${asOther.data?.semester} · importó ${asOther.data?.importedBy}`,
    asOther.status === 200 && asOther.data.source === 'Import' && asOther.data.semester === 3 && asOther.data.importedBy?.includes('Patricia'))
  const manual = await call('POST', '/assessments/apply', psi, { json: { requestId: randomUUID(), instrumentCode: 'GAD7', studentId: '20000000-0000-4000-8000-000000000001', answers: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }, notes: `PRUEBA AUTOMÁTICA ${RUN}` } })
  manualAssessmentId = manual.data?.id
  const manualOther = await call('GET', `/assessments/${manualAssessmentId}`, psi2)
  record('I23', 'una aplicación MANUAL sigue siendo solo de quien la aplicó: psicologo2 recibe 404; source Manual',
    `crear ${msg(manual)} source ${manual.data?.source} · psicologo2 ${msg(manualOther)}`, manual.status === 201 && manual.data.source === 'Manual' && manualOther.status === 404)
  const history = await call('GET', '/screening-imports?limit=10', psi)
  record('H1', 'historial de importaciones: las nuestras aparecen con quién importó y contadores',
    `HTTP ${history.status} · ${history.data.items.filter((i) => importIds.has(i.id)).map((i) => `${i.newRows} nuevas/${i.criticalCount} alertas por ${i.importedBy}`).join(' · ')}`,
    history.status === 200 && history.data.items.filter((i) => importIds.has(i.id)).length === importIds.size)

  // ----- Regla de matrícula (specs/student-number.spec.md): letra + 8 o 9 dígitos -----
  // Números de esta corrida en otra serie (50+) para no chocar con los anteriores.
  const mNum = (n, digits = 2) => `I99${NRUN}${String(n).padStart(digits, '0')}`
  const MV = { M1: mNum(51), M2: mNum(52, 3), M3: mNum(53), M4: mNum(54) }        // válidas (M2 con 9 dígitos)
  const mRows = []
  const MR = {}
  const addM = (key, number, spec = {}) => { mRows.push(buildRow({ ts: stamp(), email: fakeEmail(`m${key}`), number, first: 'Matrícula', last: key, ...spec })); MR[key] = mRows.length + 1 }
  addM('M1', MV.M1)
  addM('M2', MV.M2)
  addM('M3', MV.M3.toLowerCase())
  addM('M4', `  ${MV.M4} `)
  addM('M5', MV.M1.slice(1))                                  // sin letra (8 dígitos)
  addM('M6', `${MV.M1.slice(1)}0`)                            // solo números (9 dígitos)
  addM('M7', MV.M1.slice(0, 8))                               // letra + 7 dígitos
  addM('M8', `${MV.M1}00`)                                    // letra + 10 dígitos
  addM('M9', `${MV.M1.slice(1)}I`)                            // letra al final
  addM('M10a', `${MV.M1.slice(0, 5)}-${MV.M1.slice(5)}`)      // guion
  addM('M10b', `Í${MV.M1.slice(1)}`)                          // letra con acento
  addM('M10c', `I ${MV.M1.slice(1)}`)                         // espacio en medio
  addM('M10d', `IA${MV.M1.slice(2)}`)                         // dos letras
  addM('M11', MV.M1.slice(1), { phq: [0, 0, 0, 0, 0, 0, 0, 0, 3] })   // inválida + alerta crítica
  const mPreview = await call('POST', '/screening-imports/preview', psi, { file: toCsv(mRows) })
  const mp = mPreview.data
  const mRow = (key) => mp?.rows?.find((r) => r.row === MR[key])
  const formatError = (key) => mRow(key)?.status === 'Error' && mRow(key).errors.some((e) => e.startsWith('Matrícula inválida') && e.includes('una letra (la de la carrera) seguida de 8 o 9 dígitos, por ejemplo I21500123'))
  const showM = (key) => `${mRow(key)?.status} ${mRow(key)?.studentNumber ?? ''}${mRow(key)?.errors?.length ? ' «' + mRow(key).errors[0] + '»' : ''}`
  record('M1', `matrícula válida con 8 dígitos (${MV.M1}): New, alumno nuevo`, showM('M1'), mRow('M1')?.status === 'New' && mRow('M1').studentIsNew)
  record('M2', `matrícula válida con 9 dígitos (${MV.M2}): New, alumno nuevo`, showM('M2'), mRow('M2')?.status === 'New' && mRow('M2').studentIsNew)
  record('M3', `minúscula (${MV.M3.toLowerCase()}): válida y se normaliza a ${MV.M3}`, showM('M3'), mRow('M3')?.status === 'New' && mRow('M3').studentNumber === MV.M3)
  record('M4', `espacios alrededor («  ${MV.M4} »): válida y sin espacios`, showM('M4'), mRow('M4')?.status === 'New' && mRow('M4').studentNumber === MV.M4)
  for (const [key, label] of [['M5', 'sin letra'], ['M6', 'solo números (9)'], ['M7', '7 dígitos'], ['M8', '10 dígitos tras la letra'], ['M9', 'letra al final'],
    ['M10a', 'guion'], ['M10b', 'letra con acento'], ['M10c', 'espacio en medio'], ['M10d', 'dos letras']])
    record(key, `${label}: Error con el mensaje que explica el formato`, showM(key), formatError(key))
  const m11 = mp?.criticalAlerts?.find((a) => a.row === MR.M11)
  record('M11', 'matrícula inválida + PHQ-9A ítem 9: fila en Error Y aparece en "Revisar de inmediato" con el motivo',
    `${showM('M11')} · alerta: ${m11 ? `${m11.instrumentCode} rechazada=${m11.inErrorRow} «${m11.rejectionReason}»` : 'NO APARECE'}`,
    formatError('M11') && m11?.instrumentCode === 'PHQ9A' && m11.inErrorRow === true && m11.rejectionReason.includes('Matrícula inválida'))
  // M12: deduplicar DESPUÉS de normalizar.
  const twinTs = stamp()
  const dupCsv = toCsv([
    buildRow({ ts: twinTs, email: fakeEmail('m12'), number: mNum(55).toLowerCase(), first: 'Matrícula', last: 'Doce' }),
    buildRow({ ts: twinTs, email: fakeEmail('m12'), number: ` ${mNum(55)} `, first: 'Matrícula', last: 'Doce' })])
  const dup = await call('POST', '/screening-imports/preview', psi, { file: dupCsv })
  record('M12', `«${mNum(55).toLowerCase()}» y « ${mNum(55)} » con la misma marca temporal: la segunda es "Fila duplicada en el archivo"`,
    dup.data?.rows?.map((r) => `${r.status}${r.errors.length ? ' «' + r.errors[0] + '»' : ''}`).join(' · '),
    dup.data?.rows?.[0]?.status === 'New' && dup.data.rows[1]?.status === 'Error' && dup.data.rows[1].errors.some((e) => e.includes('Fila duplicada en el archivo')))
  // M13: confirmar; solo se crean las 4 válidas y ninguna inválida llega a students.
  const studentsBeforeM = count('students')
  const mConfirm = await call('POST', '/screening-imports', psi, { file: toCsv(mRows) })
  if (mConfirm.data?.importId) importIds.add(mConfirm.data.importId)
  const createdM = Object.values(MV).map((n) => psql(`SELECT count(*) FROM students WHERE student_number = '${n}'`)).join('')
  const badStored = Number(psql(`SELECT count(*) FROM students WHERE student_number !~ '^[A-Z][0-9]{8,9}$'`))
  record('M13', 'confirmar: HTTP 201, 4 alumnos nuevos (M1–M4, guardados normalizados), 10 filas con error y 0 matrículas inválidas en la base',
    `${msg(mConfirm)} · nuevas ${mConfirm.data?.newRows} · con error ${mConfirm.data?.errorRows} · alumnos +${count('students') - studentsBeforeM} · M1–M4 guardados: ${createdM} · inválidas en la base: ${badStored}`,
    mConfirm.status === 201 && mConfirm.data.newRows === 4 && mConfirm.data.errorRows === 10 && count('students') - studentsBeforeM === 4 && createdM === '1111' && badStored === 0)
  // M14: GET /api/people con matrícula (regla aplicada, contrato sin cambios: 200 o 404).
  const admin = await login('admin')
  const people = async (value) => (await call('GET', `/people?studentNumber=${encodeURIComponent(value)}`, admin))
  const seedChecks = []
  for (const [number, name] of [['I20260001', 'Ana Sofía'], ['I20240006', 'Alex'], ['I20220002', 'Diego']]) {
    const r = await people(number)
    seedChecks.push({ number, ok: r.status === 200 && r.data?.student?.studentNumber === number && r.data?.name?.startsWith(name) && r.data?.student?.program?.name === 'Ingeniería Informática', text: `${number} ${r.status} ${r.data?.name ?? ''} · ${r.data?.student?.program?.name ?? ''}` })
  }
  record('M14a', 'alumnos del seed en GET /api/people: HTTP 200, matrícula I… y carrera Ingeniería Informática', seedChecks.map((c) => c.text).join(' · '), seedChecks.every((c) => c.ok))
  const normalized = await people(' i20260001 ')
  record('M14b', 'GET /api/people con « i20260001 » (minúscula y espacios): se normaliza y responde 200', `HTTP ${normalized.status} ${normalized.data?.student?.studentNumber ?? ''}`, normalized.status === 200 && normalized.data?.student?.studentNumber === 'I20260001')
  const invalidPeople = []
  for (const value of ['M20260001X', 'I2026000', 'D2600001', '20260001', 'I 20260001']) invalidPeople.push(`${value}: ${(await people(value)).status}`)
  record('M14c', 'GET /api/people con matrículas inválidas (y la vieja D26…): HTTP 404', invalidPeople.join(' · '), invalidPeople.every((t) => t.endsWith(': 404')))

  // K6: el Google Form avisa el formato (el backend decide).
  const numberItem = simulated.sequence.find((item) => item.kind === 'question' && item.title === 'Matrícula')
  const formPattern = numberItem?.validation?.pattern ? new RegExp(numberItem.validation.pattern) : null
  const accepts = ['I21500123', 'i215001234', ' I21500123 ', 'N24999002'].every((v) => formPattern?.test(v))
  const rejects = ['D2600001', '21500123', 'I2150012', 'I21500123456', 'I 21500123', '21500123I'].every((v) => !formPattern?.test(v))
  record('K6', 'formulario: la pregunta Matrícula valida «letra + 8 o 9 dígitos» (acepta minúscula y espacios alrededor) y su ayuda pone el ejemplo I21500123',
    `patrón «${numberItem?.validation?.pattern}» · acepta válidas: ${accepts} · rechaza inválidas: ${rejects} · ayuda «${numberItem?.validation?.help}»`,
    accepts && rejects && numberItem?.validation?.help?.includes('I21500123'))

}

// ---------- apoyo ----------
function isSortedDesc(values) { return values.every((v, i) => i === 0 || values[i - 1] >= v) }

function parseCsvLine(line) {
  const out = []; let field = ''; let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) { if (c === '"' && line[i + 1] === '"') { field += '"'; i++ } else if (c === '"') quoted = false; else field += c }
    else if (c === '"') quoted = true
    else if (c === ',') { out.push(field); field = '' }
    else field += c
  }
  out.push(field)
  return out
}

// Ejecuta el script de Apps Script con un FormApp simulado. Devuelve los encabezados que exportaría Google
// y la secuencia de secciones y preguntas (con sus saltos), para revisar la navegación de ASSIST-A.
function simulateAppsScript() {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const source = fs.readFileSync(path.join(here, '..', 'google-form', 'crear-formulario-tamizaje.gs'), 'utf8')
  const sequence = []
  const makeItem = (kind) => {
    const item = { kind, title: '', required: false, choices: [] }
    sequence.push(item)
    const self = new Proxy(item, {
      get: (_, key) => {
        if (key === '__item') return item
        if (key === 'setTitle') return (title) => { item.title = title; return self }
        if (key === 'setRequired') return (required) => { item.required = required; return self }
        if (key === 'setHelpText') return (help) => { item.help = help; return self }
        if (key === 'setValidation') return (built) => { item.validation = built?.__data ?? null; return self }
        if (key === 'setRows') return (rows) => { item.rows = rows; return self }
        if (key === 'setChoiceValues') return (values) => { item.choices = values.map((value) => ({ value, target: null })); return self }
        if (key === 'createChoice') return (value, target) => ({ value, target: target?.__item ?? target ?? null })
        if (key === 'setChoices') return (choices) => { item.choices = choices; return self }
        return () => self
      },
    })
    return self
  }
  const formInfo = { title: '', description: '' }
  const form = new Proxy({}, {
    get: (_, key) => {
      if (key === 'setDescription') return (text) => { formInfo.description = text; return form }
      if (['addTextItem', 'addListItem', 'addMultipleChoiceItem', 'addParagraphTextItem'].includes(key)) return () => makeItem('question')
      if (key === 'addGridItem') return () => makeItem('grid')
      if (key === 'addPageBreakItem') return () => makeItem('page')
      if (key === 'addSectionHeaderItem') return () => makeItem('header')
      if (key.startsWith('get')) return () => 'https://forms.example/simulado'
      return () => form
    },
  })
  // Constructor de validación de texto: guarda el patrón y su texto de ayuda (los demás métodos se ignoran).
  const createTextValidation = () => {
    const data = {}
    const builder = new Proxy({}, {
      get: (_, key) => {
        if (key === 'requireTextMatchesPattern') return (pattern) => { data.pattern = pattern; return builder }
        if (key === 'setHelpText') return (help) => { data.help = help; return builder }
        if (key === 'build') return () => ({ __data: data })
        return () => builder
      },
    })
    return builder
  }
  const context = {
    FormApp: { create: (title) => { formInfo.title = title; return form }, createTextValidation, PageNavigationType: { SUBMIT: 'SUBMIT', CONTINUE: 'CONTINUE' } },
    Logger: { log: () => {} },
  }
  vm.runInNewContext(`${source}\ncrearFormularioTamizaje();`, context)
  const columns = ['Marca temporal', 'Dirección de correo electrónico']
  for (const item of sequence) {
    if (item.kind === 'grid') for (const row of item.rows) columns.push(`${item.title} [${row}]`)
    else if (item.kind === 'question') columns.push(item.title)
  }
  return { columns, sequence, form: formInfo }
}

let before = null
try {
  await main()
} catch (error) {
  console.error(`\nERROR: ${error.stack ?? error.message}`)
  process.exitCode = 1
} finally {
  // Limpieza: SOLO lo creado por esta corrida.
  const ids = [...importIds].map((id) => `'${id}'`).join(',')
  if (ids) {
    psql(`DELETE FROM student_assessments WHERE submission_id IN (SELECT id FROM screening_submissions WHERE import_id IN (${ids}))`)
    psql(`DELETE FROM screening_submissions WHERE import_id IN (${ids})`)
    psql(`DELETE FROM screening_imports WHERE id IN (${ids})`)
  }
  if (manualAssessmentId) psql(`DELETE FROM student_assessments WHERE id = '${manualAssessmentId}' AND notes = 'PRUEBA AUTOMÁTICA ${RUN}'`)
  const fakeIds = psql(`SELECT string_agg(quote_literal(person_id::text), ',') FROM students WHERE ${OURS_SQL}`)
  if (fakeIds) {
    psql(`DELETE FROM students WHERE person_id::text IN (${fakeIds})`)
    psql(`DELETE FROM people WHERE id::text IN (${fakeIds}) AND institutional_email LIKE '%@prueba-tamizaje.example'`)
  }
  fs.rmSync(TMP, { recursive: true, force: true })
  const after = {
    people: count('people'), students: count('students'), users: count('users'),
    imports: count('screening_imports'), submissions: count('screening_submissions'), assessments: count('student_assessments'),
  }
  const failed = results.filter((item) => !item.ok)
  console.log(`\nLimpieza (solo esta corrida): antes ${JSON.stringify(before)}\n                              después ${JSON.stringify(after)} · iguales: ${JSON.stringify(before) === JSON.stringify(after)}`)
  console.log(`CSV temporales borrados: ${!fs.existsSync(TMP)}`)
  console.log(`Resultado: ${results.length - failed.length} OK, ${failed.length} FALLA${failed.length ? ` (${failed.map((item) => item.id).join(', ')})` : ''}`)
  if (failed.length) process.exitCode = 1
}
