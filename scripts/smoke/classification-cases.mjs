// Pruebas de la Fase 4 (grupos de atención A/B/C/D) contra la API REAL.
// Reproduce los casos G1–G38 y las pruebas de API S1–S3 y F1–F5 de specs/classification.spec.md,
// e imprime esperado contra obtenido, caso por caso.
//
// Uso (con los contenedores arriba):   node scripts/smoke/classification-cases.mjs
// Variables opcionales: API_URL, DB_CONTAINER, DEMO_PASSWORD (igual que los otros scripts).
//
// Datos: alumnos FICTICIOS (matrícula I98<corrida de 4 dígitos><nn>, válida según specs/student-number.spec.md), creados importando CSV generados en una carpeta temporal
// (nunca en el repo) y con aplicaciones manuales hechas por psicologo y psicologo2.
// Limpieza: al final borra SOLO lo que creó esta corrida y muestra los conteos antes y después.
import { execFileSync } from 'node:child_process'
import { randomInt, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const API = process.env.API_URL ?? 'https://localhost:6120/api'
const DB = process.env.DB_CONTAINER ?? 'tecnm-identity-postgres'
const PASSWORD = process.env.DEMO_PASSWORD ?? 'TecNM-Demo-2026!'
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname)) { console.error('Este script solo se ejecuta contra localhost.'); process.exit(1) }
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const RUN = randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase()
// Matrículas ficticias válidas: I98{NRUN}{nn} (año 98: prueba de grupos; las de tamizajes usan 99).
const NRUN = String(randomInt(0, 10000)).padStart(4, '0')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'grupos-prueba-'))
const PSI2_ID = psqlSafe(`SELECT p.person_id FROM psychologists p JOIN users u ON u.person_id = p.person_id WHERE u.username = 'psicologo2'`)
const results = []
const importIds = new Set()
const manualIds = []
let psi2Deactivated = false

// ---------- utilidades ----------
function psql(sql) { return execFileSync('docker', ['exec', DB, 'sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1 -c "$1"', 'sh', sql], { encoding: 'utf8' }).trim() }
function psqlSafe(sql) { try { return psql(sql) } catch { return '' } }
const count = (table, where = 'true') => Number(psql(`SELECT count(*) FROM ${table} WHERE ${where}`))
const snapshotCounts = () => ({
  people: count('people'), students: count('students'), users: count('users'),
  imports: count('screening_imports'), submissions: count('screening_submissions'), assessments: count('student_assessments'),
})

async function login(username) {
  const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) })
  if (res.status !== 200) throw new Error(`No se pudo iniciar sesión como ${username} (HTTP ${res.status}).`)
  return res.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ')
}
async function call(method, url, cookie, { json, file } = {}) {
  const headers = cookie ? { Cookie: cookie } : {}
  let body
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json) }
  if (file) { body = new FormData(); body.append('file', new Blob([file], { type: 'text/csv' }), 'respuestas.csv') }
  const res = await fetch(`${API}${url}`, { method, headers, body })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { status: res.status, data }
}
function record(id, situation, expected, obtained, ok) {
  results.push({ id, ok })
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${id.padEnd(4)} ${situation}\n${' '.repeat(11)}esperado: ${expected}\n${' '.repeat(11)}obtenido: ${obtained}`)
}

// ---------- CSV ficticios (formato actual del formulario, sin prefijos) ----------
let HEADERS = []
const LABELS = {}, TEXTS = {}
const SUBSTANCES = ['Tabaco', 'Alcohol', 'Cannabis', 'Cocaína', 'Anfetaminas/Estimulantes', 'Inhalantes', 'Sedantes/Hipnóticos']
const header = (code, n) => (n === 'E' ? 'Describe el evento traumático' : TEXTS[code][n])
const assistHeader = (n, substance) => `${substance} · ${TEXTS.ASSISTA[n]}`

let minute = 0
const BASE = Date.UTC(2024, 0, 1, 12, 0, 0) + (parseInt(RUN.slice(0, 4), 16) % 40000) * 60_000
function stamp() {
  const date = new Date(BASE + (minute++) * 7 * 60_000)
  const pad = (v) => String(v).padStart(2, '0')
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:00`
}
const number = (n) => `I98${NRUN}${String(n).padStart(2, '0')}`

// Fila con respuestas como VALORES (se convierten a la etiqueta, como exporta Google).
// Por defecto: GAD-7, PHQ-9A y ASQ-A en 0, ASSIST-A sin uso y sin CRIES-8. null = instrumento sin responder.
function row(n, spec = {}) {
  const cells = {
    'Marca temporal': spec.ts ?? stamp(), 'Dirección de correo electrónico': `zzg${RUN.toLowerCase()}${n}@prueba-grupos.example`,
    'Matrícula': number(n), 'Nombre(s)': 'Prueba', 'Apellido paterno': `Grupo${n}`, 'Apellido materno': '',
    'Carrera': 'Ingeniería Informática', 'Semestre': '3', 'Año de ingreso': '2024',
  }
  const put = (code, values) => values?.forEach((v, i) => { if (v !== null) cells[header(code, i + 1)] = LABELS[code][i + 1][v] })
  put('GAD7', spec.gad === undefined ? [0, 0, 0, 0, 0, 0, 0] : spec.gad)
  put('PHQ9A', spec.phq === undefined ? [0, 0, 0, 0, 0, 0, 0, 0, 0] : spec.phq)
  put('ASQA', spec.asq === undefined ? [0, 0, 0, 0, 0] : spec.asq)
  if (spec.cries) { put('CRIES8', spec.cries); cells[header('CRIES8', 'E')] = 'Evento ficticio de prueba' }
  if (spec.assist !== null) {
    for (const substance of SUBSTANCES) {
      const values = spec.assist?.[substance]
      cells[assistHeader(1, substance)] = LABELS.ASSISTA[1][values ? 1 : 0]
      if (values) for (let q = 2; q <= 7; q++) cells[assistHeader(q, substance)] = LABELS.ASSISTA[q][values[q - 1]]
    }
  }
  return cells
}
function toCsv(rows) {
  const field = (value) => { const text = String(value ?? ''); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text }
  const text = '﻿' + [HEADERS.map(field).join(','), ...rows.map((r) => HEADERS.map((h) => field(r[h])).join(','))].join('\r\n') + '\r\n'
  const file = path.join(TMP, `grupos-${randomUUID().slice(0, 8)}.csv`)
  fs.writeFileSync(file, text)
  return fs.readFileSync(file)
}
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

// ---------- casos ----------
async function main() {
  before = snapshotCounts()
  console.log(`Corrida ${RUN} · CSV temporales en ${TMP}\nAntes: ${JSON.stringify(before)}\n`)
  const psi = await login('psicologo')
  const psi2 = await login('psicologo2')
  const template = await fetch(`${API}/screening-imports/template`, { headers: { Cookie: psi } })
  HEADERS = parseCsvLine((await template.text()).replace(/^﻿/, '').trim())
  for (const code of ['GAD7', 'PHQ9A', 'CRIES8', 'ASQA', 'ASSISTA']) {
    const detail = await call('GET', `/instruments/${code}/items`, psi)
    LABELS[code] = Object.fromEntries(detail.data.items.map((item) => [item.itemNumber, Object.fromEntries(item.options.map((o) => [o.value, o.label]))]))
    TEXTS[code] = Object.fromEntries(detail.data.items.map((item) => [item.itemNumber, item.questionText]))
  }

  const importRows = async (rows) => {
    const res = await call('POST', '/screening-imports', psi, { file: toCsv(rows) })
    if (res.data?.importId) importIds.add(res.data.importId)
    if (res.status !== 201) throw new Error(`Importación fallida: ${res.status} ${JSON.stringify(res.data).slice(0, 300)}`)
    return res.data
  }
  const studentId = (n) => psql(`SELECT person_id FROM students WHERE student_number = '${number(n)}'`)
  const classification = async (n, cookie = psi) => (await call('GET', `/screenings/students/${studentId(n)}`, cookie)).data?.classification
  const apply = async (cookie, code, n, answers) => {
    const res = await call('POST', '/assessments/apply', cookie, { json: { requestId: randomUUID(), instrumentCode: code, studentId: studentId(n), answers, notes: `PRUEBA GRUPOS ${RUN}` } })
    if (res.status !== 201) throw new Error(`Aplicación manual fallida: ${res.status} ${JSON.stringify(res.data).slice(0, 300)}`)
    manualIds.push(res.data.id)
    return res.data
  }
  const answers = (values) => Object.fromEntries(values.map((v, i) => [i + 1, v]))
  const shown = (c) => !c ? 'sin respuesta' : `${c.group ? `Grupo ${c.group} · ${c.label}` : 'Sin grupo'}${c.incomplete ? ` · incompleto (faltan ${c.missing.join(', ')})` : ''}` +
    ` · decide: ${c.reasons.filter((r) => r.decisive).map((r) => `«${r.text}»`).join(' ') || '—'}`
  const is = (c, group, { incomplete = false, missing = [] } = {}) =>
    !!c && c.group === group && c.incomplete === incomplete && JSON.stringify([...c.missing].sort()) === JSON.stringify([...missing].sort())

  // ----- Primera importación: casos de un solo tamizaje (y el primer tamizaje de los casos con historial) -----
  const C = {}   // caso → { n, situación, esperado, verificar }
  let next = 1
  const cases = [
    ['G1', 'Todo en el nivel más bajo', {}, 'A'],
    ['G2', 'GAD-7 = 4 (Mínima, límite)', { gad: [1, 1, 1, 1, 0, 0, 0] }, 'A'],
    ['G3', 'GAD-7 = 5 (Leve, límite)', { gad: [1, 1, 1, 1, 1, 0, 0] }, 'B'],
    ['G4', 'GAD-7 = 9 (Leve)', { gad: [3, 3, 3, 0, 0, 0, 0] }, 'B'],
    ['G5', 'GAD-7 = 10 (Moderada, límite)', { gad: [3, 3, 3, 1, 0, 0, 0] }, 'C'],
    ['G6', 'GAD-7 = 14 (Moderada)', { gad: [3, 3, 3, 3, 2, 0, 0] }, 'C'],
    ['G7', 'GAD-7 = 15 (Grave, límite)', { gad: [3, 3, 3, 3, 3, 0, 0] }, 'D'],
    ['G8', 'PHQ-9A = 4, ítem 9 = 0', { phq: [1, 1, 1, 1, 0, 0, 0, 0, 0] }, 'A'],
    ['G9', 'PHQ-9A = 5 (Depresión leve)', { phq: [1, 1, 1, 1, 1, 0, 0, 0, 0] }, 'B'],
    ['G10', 'PHQ-9A = 10 (Depresión moderada)', { phq: [3, 3, 3, 1, 0, 0, 0, 0, 0] }, 'C'],
    ['G11', 'PHQ-9A = 15 (moderadamente grave, límite) — D-4', { phq: [3, 3, 3, 3, 3, 0, 0, 0, 0] }, 'D'],
    ['G12', 'PHQ-9A = 20 (Depresión grave)', { phq: [3, 3, 3, 3, 3, 3, 2, 0, 0] }, 'D'],
    ['G13', 'PHQ-9A total 1 solo por el ítem 9 = 1 (alerta crítica)', { phq: [0, 0, 0, 0, 0, 0, 0, 0, 1] }, 'D'],
    ['G14', 'CRIES-8 = 16 (límite, sin indicios)', { cries: [5, 5, 5, 1, 0, 0, 0, 0] }, 'A'],
    ['G15', 'CRIES-8 = 17 (Alto riesgo, límite) — D-5', { cries: [5, 5, 5, 1, 1, 0, 0, 0] }, 'C'],
    ['G16', 'ASQ-A P1 = Sí (Positivo)', { asq: [1, 0, 0, 0, 0] }, 'C'],
    ['G17', 'ASQ-A P5 = Sí (Riesgo inmediato, alerta)', { asq: [0, 0, 0, 0, 1] }, 'D'],
    ['G18', 'ASSIST-A Tabaco = 3 (Bajo, límite)', { assist: { Tabaco: [1, 3, 0, 0, 0, 0, 0] } }, 'A'],
    ['G19', 'ASSIST-A Tabaco = 4 (Moderado, límite) — D-7', { assist: { Tabaco: [1, 4, 0, 0, 0, 0, 0] } }, 'C'],
    ['G20', 'ASSIST-A Alcohol = 10 (Bajo, límite)', { assist: { Alcohol: [1, 4, 0, 0, 0, 6, 0] } }, 'A'],
    ['G21', 'ASSIST-A Alcohol = 11 (Moderado, límite)', { assist: { Alcohol: [1, 2, 3, 0, 0, 6, 0] } }, 'C'],
    ['G22', 'ASSIST-A Alcohol = 26 (Moderado, límite)', { assist: { Alcohol: [1, 6, 6, 6, 8, 0, 0] } }, 'C'],
    ['G23', 'ASSIST-A Cannabis = 27 (Alto, límite) — D-6', { assist: { Cannabis: [1, 6, 6, 7, 8, 0, 0] } }, 'D'],
    ['G24', 'ASSIST-A Tabaco Bajo (3) y Alcohol Moderado (15): manda la más alta y la explicación nombra Alcohol', { assist: { Tabaco: [1, 3, 0, 0, 0, 0, 0], Alcohol: [1, 4, 5, 0, 0, 6, 0] } }, 'C'],
    ['G25', 'GAD-7 Leve + PHQ-9A Depresión moderada (gana el más alto)', { gad: [1, 1, 1, 1, 1, 0, 0], phq: [3, 3, 3, 1, 0, 0, 0, 0, 0] }, 'C'],
    ['G26', 'GAD-7 Grave + ASQ-A Positivo', { gad: [3, 3, 3, 3, 3, 0, 0], asq: [1, 0, 0, 0, 0] }, 'D'],
    ['G34', 'Solo GAD-7 y PHQ-9A en lo más bajo (faltan ASQ-A y ASSIST-A) — D-8', { asq: null, assist: null }, null, { incomplete: true, missing: ['ASQA', 'ASSISTA'] }],
    ['G35', 'Solo GAD-7 Moderada (faltan tres) — D-8', { gad: [3, 3, 3, 1, 0, 0, 0], phq: null, asq: null, assist: null }, 'C', { incomplete: true, missing: ['PHQ9A', 'ASQA', 'ASSISTA'] }],
    ['G36', 'Las cuatro base en lo más bajo y CRIES-8 nunca respondido (opcional)', {}, 'A'],
    ['G37', 'PHQ-9A rechazado por error (falta el ítem 2) y sin otro PHQ-9A', { phq: [0, null, 0, 0, 0, 0, 0, 0, 0] }, null, { incomplete: true, missing: ['PHQ9A'] }],
  ]
  const rowsFirst = []
  for (const [id, situation, spec, group, extra] of cases) {
    C[id] = { n: next++, situation, group, extra }
    rowsFirst.push(row(C[id].n, spec))
  }
  // Casos con historial o con aplicaciones manuales: su primer tamizaje.
  for (const id of ['G27', 'G28', 'G29', 'G30', 'G31', 'G32', 'G33', 'G38']) C[id] = { n: next++ }
  rowsFirst.push(row(C.G27.n, { gad: [3, 3, 3, 3, 3, 0, 0] }))                    // octubre: GAD-7 Grave
  rowsFirst.push(row(C.G28.n, { phq: [0, 0, 0, 0, 0, 0, 0, 0, 1] }))              // octubre: alerta PHQ-9A ítem 9
  rowsFirst.push(row(C.G29.n, { cries: [5, 5, 5, 5, 0, 0, 0, 0] }))               // febrero: CRIES-8 = 20
  rowsFirst.push(row(C.G30.n, { cries: [5, 5, 5, 5, 0, 0, 0, 0] }))               // febrero: CRIES-8 = 20
  for (const id of ['G31', 'G32', 'G33', 'G38']) rowsFirst.push(row(C[id].n))     // tamizaje base, todo bajo
  const first = await importRows(rowsFirst)
  const g37row = first.rows.find((r) => r.studentNumber === number(C.G37.n))
  console.log(`Importación 1: ${first.newRows} respuestas nuevas, ${first.errorRows} con error · G37: PHQ9A ${g37row?.instruments.find((i) => i.code === 'PHQ9A')?.status}\n`)

  // F3 (antes de la segunda importación): G27 está en D por su GAD-7 Grave.
  const g27before = await classification(C.G27.n)

  // ----- Segunda importación: tamizajes posteriores -----
  await importRows([
    row(C.G27.n),                                         // noviembre: GAD-7 Mínima
    row(C.G28.n),                                         // noviembre: todo bajo
    row(C.G29.n),                                         // posterior sin CRIES-8
    row(C.G30.n, { cries: [5, 0, 0, 0, 0, 0, 0, 0] }),    // noviembre: CRIES-8 = 5
  ])

  // ----- Aplicaciones manuales (más recientes que los tamizajes de 2024) -----
  await apply(psi, 'GAD7', C.G31.n, answers([3, 3, 3, 1, 0, 0, 0]))         // G31: yo, GAD-7 Moderada
  await apply(psi2, 'GAD7', C.G32.n, answers([3, 3, 3, 1, 0, 0, 0]))        // G32: otro psicólogo, GAD-7 Moderada
  await apply(psi2, 'PHQ9A', C.G33.n, answers([0, 0, 0, 0, 0, 0, 0, 0, 1])) // G33: otro psicólogo, alerta crítica
  // G38: empate de fecha entre el GAD-7 del tamizaje (Mínima) y uno manual mío (Moderada).
  const manual38 = await apply(psi, 'GAD7', C.G38.n, answers([3, 3, 3, 1, 0, 0, 0]))
  const import38 = psql(`SELECT a.id FROM student_assessments a JOIN clinical_instruments i ON i.id = a.instrument_id WHERE a.student_id = '${studentId(C.G38.n)}' AND i.code = 'GAD7' AND a.source = 'Import'`)
  psql(`UPDATE student_assessments SET applied_at = (SELECT applied_at FROM student_assessments WHERE id = '${import38}') WHERE id = '${manual38.id}' AND notes = 'PRUEBA GRUPOS ${RUN}'`)
  // Desempate por mayor riesgo: debe ganar la manual (Moderada) sin importar cuál id es mayor.
  const manualIdIsGreater = manual38.id.toLowerCase() > import38.toLowerCase()   // .NET compara Guid como su texto en minúsculas

  // ----- Resultados G1–G38 -----
  const all = {}
  for (const id of Object.keys(C)) all[id] = await classification(C[id].n)
  const ordered = Object.keys(C).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
  for (const id of ordered) {
    const c = all[id]
    const { situation, group, extra } = C[id]
    if (situation === undefined) continue
    const expected = `${group ? `Grupo ${group}` : 'Sin grupo'}${extra?.incomplete ? ` · incompleto (faltan ${extra.missing.join(', ')})` : ''}`
    let ok = is(c, group, extra)
    if (id === 'G24') ok &&= c.reasons.some((r) => r.decisive && r.instrumentCode === 'ASSISTA' && r.substance === 'Alcohol')
    if (id === 'G36') ok &&= c.reasons.some((r) => r.kind === 'NotAnswered' && r.instrumentCode === 'CRIES8' && r.text.includes('opcional'))
    if (id === 'G13' || id === 'G17') ok &&= c.reasons.some((r) => r.decisive && r.kind === 'CriticalAlert')
    record(id, situation, expected, shown(c), ok)
  }
  const more = [
    ['G27', 'Octubre GAD-7 Grave; noviembre GAD-7 Mínima (cuenta el más reciente)', 'Grupo A', is(all.G27, 'A')],
    ['G28', 'Octubre con alerta PHQ-9A ítem 9; noviembre todo bajo (alerta en el historial) — D-3', 'Grupo D, por "Alerta crítica en el historial" con su fecha',
      is(all.G28, 'D') && all.G28.reasons.some((r) => r.decisive && r.kind === 'CriticalAlert' && r.text.includes('en el historial') && /\d\d\/\d\d\/\d{4}/.test(r.text))],
    ['G29', 'CRIES-8 = 20 en febrero; tamizaje posterior sin CRIES-8 (sigue contando) — D-5, D-9', 'Grupo C', is(all.G29, 'C')],
    ['G30', 'Febrero CRIES-8 = 20; noviembre CRIES-8 = 5 (cuenta el más reciente)', 'Grupo A', is(all.G30, 'A')],
    ['G31', 'Tamizaje todo bajo + GAD-7 Moderada aplicado en consulta por MÍ después (D-2)', 'Grupo C, con fuente "aplicado en consulta"',
      is(all.G31, 'C') && all.G31.reasons.some((r) => r.decisive && r.source === 'Manual' && r.text.includes('aplicado en consulta'))],
    ['G32', 'Igual que G31, pero la aplicó OTRO psicólogo (D-2)', 'Grupo A para mí; Grupo C para psicologo2', null],
    ['G33', 'Alerta crítica en una aplicación manual de OTRO psicólogo (D-2, D-3)', 'Grupo A para mí; Grupo D para psicologo2', null],
    ['G38', 'Empate de fecha entre GAD-7 del tamizaje (Mínima) y GAD-7 manual (Moderada)', 'Grupo C: cuenta la de mayor riesgo, sin importar el id',
      is(all.G38, 'C') && all.G38.reasons.some((r) => r.decisive && r.instrumentCode === 'GAD7' && r.source === 'Manual')],
  ]
  const g32other = await classification(C.G32.n, psi2)
  const g33other = await classification(C.G33.n, psi2)
  more[5][3] = is(all.G32, 'A') && is(g32other, 'C')
  more[6][3] = is(all.G33, 'A') && is(g33other, 'D') && !all.G33.reasons.some((r) => r.kind === 'CriticalAlert')
  for (const [id, situation, expected, ok] of more) {
    let obtained = shown(all[id])
    if (id === 'G32') obtained = `para mí: ${shown(all.G32)} · para psicologo2: ${shown(g32other)}`
    if (id === 'G33') obtained = `para mí: ${shown(all.G33)} · para psicologo2: ${shown(g33other)}`
    if (id === 'G38') obtained += ` · fechas iguales: ${psql(`SELECT count(DISTINCT applied_at) FROM student_assessments WHERE id IN ('${import38}', '${manual38.id}')`) === '1'} · id mayor: ${manualIdIsGreater ? 'la manual' : 'la del tamizaje (el id habría elegido A)'}`
    record(id, situation, expected, obtained, ok)
  }

  // ----- Pruebas de API -----
  record('F3', 'Una importación nueva cambia el grupo en la siguiente consulta, sin otra acción (G27)', 'antes D (GAD-7 Grave), después A',
    `antes ${g27before?.group}, después ${all.G27?.group}`, g27before?.group === 'D' && all.G27?.group === 'A')

  const list = (qs, cookie = psi) => call("GET", `/screenings/students?q=I98${NRUN}&${qs}${qs.includes("limit=") ? "" : "&limit=50"}`, cookie)
  const ours = (await list('')).data
  const expectedGroup = Object.fromEntries(Object.keys(C).map((id) => [number(C[id].n), all[id]?.group ?? null]))
  const mismatch = ours.items.filter((item) => (item.group.code ?? null) !== expectedGroup[item.studentNumber])
  record('F5', 'La lista y el detalle dan el mismo grupo para cada alumno', `${Object.keys(C).length} alumnos, 0 diferencias`,
    `${ours.total} alumnos en la lista · diferencias: ${mismatch.length}`, ours.total === Object.keys(C).length && mismatch.length === 0)

  const groupOf = (items) => items.map((item) => item.group.code ?? 'none')
  const fD = await list('group=D'), fCD = await list('group=c,d'), fNone = await list('group=none'), fBad = await list('group=X')
  const countOf = (g) => Object.values(expectedGroup).filter((v) => (v ?? 'none') === g).length
  record('F1', 'Filtro por grupo', `group=D solo D (${countOf('D')}); group=c,d C y D (${countOf('C') + countOf('D')}); group=none sin grupo (${countOf('none')}); group=X → 400`,
    `D: ${fD.data.total} [${[...new Set(groupOf(fD.data.items))]}] · C,D: ${fCD.data.total} [${[...new Set(groupOf(fCD.data.items))]}] · none: ${fNone.data.total} [${[...new Set(groupOf(fNone.data.items))]}] · X: HTTP ${fBad.status} «${fBad.data?.message}»`,
    fD.data.total === countOf('D') && groupOf(fD.data.items).every((g) => g === 'D')
      && fCD.data.total === countOf('C') + countOf('D') && groupOf(fCD.data.items).every((g) => g === 'C' || g === 'D')
      && fNone.data.total === countOf('none') && groupOf(fNone.data.items).every((g) => g === 'none') && fBad.status === 400)

  const sorted = (await list('sort=group')).data.items
  const rank = (g) => ({ D: 4, C: 3, B: 2, A: 1 })[g] ?? 0
  const sortOk = sorted.every((item, i) => i === 0 || rank(sorted[i - 1].group.code) > rank(item.group.code)
    || (rank(sorted[i - 1].group.code) === rank(item.group.code) && sorted[i - 1].lastSubmittedAt >= item.lastSubmittedAt))
  const p1 = (await list('sort=group&limit=10&page=1')).data, p2 = (await list('sort=group&limit=10&page=2')).data
  const overlap = p1.items.filter((a) => p2.items.some((b) => b.studentId === a.studentId)).length
  record('F2', 'sort=group: D, C, B, A, sin grupo; dentro de cada grupo lo más reciente primero; paginado sin repetir', 'orden correcto y páginas sin repetidos',
    `orden: ${groupOf(sorted).join('')} · correcto ${sortOk} · página 1: ${p1.items.length}, página 2: ${p2.items.length}, repetidos ${overlap}, total ${p1.total}`,
    sortOk && overlap === 0 && p1.items.length === 10 && p1.total === ours.total)

  const texts = Object.values(all).flatMap((c) => [c.label ?? '', c.suggestedAction ?? '', ...c.reasons.map((r) => r.text)])
  const forbidden = texts.filter((t) => /diagn[oó]stic|padece/i.test(t))
  record('F4', 'Ningún texto del grupo dice "diagnóstico" ni "padece"', '0 textos', `${texts.length} textos revisados · con palabras prohibidas: ${forbidden.length}`, forbidden.length === 0)

  // ----- Seguridad -----
  const detailUrl = `/screenings/students/${studentId(C.G1.n)}`
  const statuses = async (cookie) => [(await call('GET', `/screenings/students?group=A`, cookie)).status, (await call('GET', detailUrl, cookie)).status]
  record('S1', 'Sin sesión', 'HTTP 401 en lista y detalle', (await statuses(null)).join(', '), (await statuses(null)).every((s) => s === 401))
  const asStudent = await statuses(await login('alumno')), asAdmin = await statuses(await login('admin'))
  record('S2', 'Alumno y administrador', 'HTTP 403 en lista y detalle', `alumno ${asStudent.join(', ')} · admin ${asAdmin.join(', ')}`, [...asStudent, ...asAdmin].every((s) => s === 403))
  psql(`UPDATE psychologists SET is_active = false WHERE person_id = '${PSI2_ID}'`); psi2Deactivated = true
  const noProfile = await statuses(psi2)
  psql(`UPDATE psychologists SET is_active = true WHERE person_id = '${PSI2_ID}'`); psi2Deactivated = false
  const restored = psql(`SELECT is_active FROM psychologists WHERE person_id = '${PSI2_ID}'`)
  record('S3', 'Psicólogo sin ficha vigente (psicologo2 desactivado y luego restaurado)', 'HTTP 404 en lista y detalle; ficha restaurada',
    `${noProfile.join(', ')} · ficha restaurada: is_active = ${restored}`, noProfile.every((s) => s === 404) && restored === 't')
}

let before = null
try {
  await main()
} catch (error) {
  console.error(`\nERROR: ${error.stack ?? error.message}`)
  process.exitCode = 1
} finally {
  if (psi2Deactivated && PSI2_ID) psql(`UPDATE psychologists SET is_active = true WHERE person_id = '${PSI2_ID}'`)
  // Limpieza: SOLO lo creado por esta corrida.
  const fakeIds = psql(`SELECT string_agg(quote_literal(person_id::text), ',') FROM students WHERE student_number ~ '^I98${NRUN}[0-9]{2}$'`)
  if (fakeIds) psql(`DELETE FROM student_assessments WHERE student_id::text IN (${fakeIds})`)
  const ids = [...importIds].map((id) => `'${id}'`).join(',')
  if (ids) {
    psql(`DELETE FROM screening_submissions WHERE import_id IN (${ids})`)
    psql(`DELETE FROM screening_imports WHERE id IN (${ids})`)
  }
  if (fakeIds) {
    psql(`DELETE FROM students WHERE person_id::text IN (${fakeIds})`)
    psql(`DELETE FROM people WHERE id::text IN (${fakeIds}) AND institutional_email LIKE '%@prueba-grupos.example'`)
  }
  fs.rmSync(TMP, { recursive: true, force: true })
  const after = snapshotCounts()
  const failed = results.filter((item) => !item.ok)
  console.log(`\nLimpieza (solo esta corrida): antes ${JSON.stringify(before)}\n                              después ${JSON.stringify(after)} · iguales: ${JSON.stringify(before) === JSON.stringify(after)}`)
  console.log(`psicologo2 activo: ${psql(`SELECT is_active FROM psychologists WHERE person_id = '${PSI2_ID}'`)}`)
  console.log(`Resultado: ${results.length - failed.length} OK, ${failed.length} FALLA${failed.length ? ` (${failed.map((item) => item.id).join(', ')})` : ''}`)
  if (failed.length) process.exitCode = 1
}
