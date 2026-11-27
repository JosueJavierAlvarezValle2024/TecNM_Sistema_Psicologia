// Pruebas de humo de la Fase 3 (instrumentos clínicos y scoring) contra la API REAL.
// Reproduce la tabla de casos de specs/instruments.spec.md e imprime esperado contra obtenido.
//
// Uso (con los contenedores arriba):   node scripts/smoke/assessments-cases.mjs
// Variables opcionales: API_URL (https://localhost:6120/api), DB_CONTAINER (tecnm-identity-postgres),
//                       DEMO_PASSWORD (contraseña demo compartida de specs/psychologists.spec.md).
//
// Qué toca en la base:
// - Crea aplicaciones marcadas con notes = 'PRUEBA AUTOMÁTICA <id de corrida>' y al final borra SOLO esas
//   (por id y por marca). Muestra el conteo de student_assessments antes y después.
// - E17 pone is_active = false en la ficha de `psicologo` y la restaura siempre (también si algo falla).
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const API = process.env.API_URL ?? 'https://localhost:6120/api'
const DB = process.env.DB_CONTAINER ?? 'tecnm-identity-postgres'
const PASSWORD = process.env.DEMO_PASSWORD ?? 'TecNM-Demo-2026!'

// Solo para el entorno local de desarrollo (certificado autofirmado).
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname)) {
  console.error('Este script solo se ejecuta contra localhost.')
  process.exit(1)
}
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const RUN = randomUUID().slice(0, 8)
const MARK = `PRUEBA AUTOMÁTICA ${RUN}`
const ANA = '20000000-0000-4000-8000-000000000001' // alumno, Active
const BAJA = '20000000-0000-4000-8000-000000000002' // alumno.baja, TemporaryLeave
const PSI = '20000000-0000-4000-8000-000000000007' // psicologo
const SUBSTANCES = ['Tabaco', 'Alcohol', 'Cannabis', 'Cocaína', 'Anfetaminas/Estimulantes', 'Inhalantes', 'Sedantes/Hipnóticos']

const created = new Set()
const results = []

// ---------- utilidades ----------
function psql(sql) {
  // El SQL viaja como argumento posicional ($1), sin interpolarlo en el comando del shell.
  return execFileSync('docker', ['exec', DB, 'sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1 -c "$1"', 'sh', sql],
    { encoding: 'utf8' }).trim()
}

async function login(username) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: PASSWORD }),
  })
  if (res.status !== 200) throw new Error(`No se pudo iniciar sesión como ${username} (HTTP ${res.status}).`)
  return res.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ')
}

async function call(method, path, cookie, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { json = text }
  return { status: res.status, json }
}

async function apply(cookie, body, requestId = randomUUID()) {
  const res = await call('POST', '/assessments/apply', cookie, { requestId, studentId: ANA, notes: MARK, ...body })
  if ((res.status === 201 || res.status === 200) && res.json?.id) created.add(res.json.id)
  return res
}

const markedCount = () => Number(psql(`SELECT count(*) FROM student_assessments WHERE notes = '${MARK}'`))
const answersOf = (values) => Object.fromEntries(values.map((value, index) => [String(index + 1), value]))
const substanceAnswers = (used) => Object.fromEntries(SUBSTANCES.map((name) => [name, used[name]
  ? Object.fromEntries(used[name].map((value, index) => [`P${index + 1}`, value]))
  : { P1: 0 }]))

function record(id, sent, expected, obtained, ok) {
  results.push({ id, sent, expected, obtained, ok })
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${id.padEnd(4)} esperado: ${expected}\n${' '.repeat(11)}obtenido: ${obtained}`)
}

const describe = (r) => r.status >= 400
  ? `HTTP ${r.status} «${r.json?.message ?? ''}»`
  : `HTTP ${r.status} · total ${r.json.totalScore ?? 'null'} · ${r.json.riskLevel} · ${r.json.criticalFlag ? `ALERTA: ${r.json.criticalDetails}` : 'sin alerta'}`

// ---------- casos válidos ----------
async function scoredCase(cookie, id, instrumentCode, values, total, level, alert, extra = {}) {
  const res = await apply(cookie, { instrumentCode, answers: answersOf(values), ...extra })
  const expected = `HTTP 201 · total ${total ?? 'null'} · ${level} · ${alert ? `ALERTA: …${alert}…` : 'sin alerta'}`
  const ok = res.status === 201 && res.json.totalScore === total && res.json.riskLevel === level
    && (alert ? res.json.criticalFlag === true && res.json.criticalDetails?.includes(alert) : res.json.criticalFlag === false)
  record(id, values.join(' '), expected, describe(res), ok)
  return res
}

async function criesCase(cookie, id, values, intrusion, avoidance, total, level) {
  const res = await apply(cookie, { instrumentCode: 'CRIES8', answers: answersOf(values), traumaticEvent: 'Caso de prueba' })
  const sub = (name) => res.json?.subscales?.find((item) => item.name === name)?.score
  const expected = `HTTP 201 · Intrusión ${intrusion} · Evitación ${avoidance} · total ${total} · ${level}`
  const obtained = res.status === 201
    ? `HTTP 201 · Intrusión ${sub('Intrusión')} · Evitación ${sub('Evitación')} · total ${res.json.totalScore} · ${res.json.riskLevel}`
    : describe(res)
  const ok = res.status === 201 && sub('Intrusión') === intrusion && sub('Evitación') === avoidance
    && res.json.totalScore === total && res.json.riskLevel === level && res.json.criticalFlag === false
  record(id, values.join(' '), expected, obtained, ok)
}

async function assistCase(cookie, id, used, expectedBySubstance, overall) {
  const res = await apply(cookie, { instrumentCode: 'ASSISTA', substanceAnswers: substanceAnswers(used) })
  const fmt = (list) => list.map(([name, score, level]) => `${name} ${score} ${level}`).join(' · ')
  const expectedList = SUBSTANCES.map((name) => [name, ...(expectedBySubstance[name] ?? [0, 'Sin uso reportado'])])
  const obtainedList = (res.json?.substances ?? []).map((item) => [item.name, item.score, item.level])
  // Se muestran las sustancias usadas y, aparte, cuántas quedaron en "0 Sin uso reportado".
  const noUse = (list) => `${list.filter(([, score, level]) => score === 0 && level === 'Sin uso reportado').length} en 0 Sin uso reportado`
  const shown = (list) => [fmt(list.filter(([name]) => expectedBySubstance[name])), noUse(list)].filter(Boolean).join(' · ')
  const expected = `HTTP 201 · general ${overall} · ${shown(expectedList)}`
  const obtained = res.status === 201 ? `HTTP ${res.status} · general ${res.json.riskLevel} · ${shown(obtainedList)}` : describe(res)
  const ok = res.status === 201 && res.json.riskLevel === overall && res.json.totalScore === null
    && res.json.criticalFlag === false && JSON.stringify(obtainedList) === JSON.stringify(expectedList)
  record(id, Object.entries(used).map(([name, values]) => `${name} ${values.join(' ')}`).join(' · ') || 'todas P1 = 0', expected, obtained, ok)
}

// Compara lo guardado en la base (raw_answers y computed_scores) con la forma del plan (5.6), sin importar el orden de las claves.
const canonical = (value) => JSON.stringify(value, (_, inner) => inner && typeof inner === 'object' && !Array.isArray(inner)
  ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b))) : inner)
async function storedCase(cookie, id, sent, body, expectedRaw, expectedComputed, expectedColumns) {
  const res = await apply(cookie, body)
  if (res.status !== 201) return record(id, sent, 'HTTP 201', describe(res), false)
  const row = JSON.parse(psql(`SELECT json_build_object('raw', raw_answers, 'computed', computed_scores, 'risk_level', risk_level,
    'total_score', total_score, 'critical_flag', critical_flag, 'traumatic_event', traumatic_event) FROM student_assessments WHERE id = '${res.json.id}'`))
  const columns = { risk_level: row.risk_level, total_score: row.total_score, critical_flag: row.critical_flag, traumatic_event: row.traumatic_event }
  const ok = canonical(row.raw) === canonical(expectedRaw) && canonical(row.computed) === canonical(expectedComputed)
    && canonical(columns) === canonical(expectedColumns)
  record(id, sent, `raw ${canonical(expectedRaw)} | computed ${canonical(expectedComputed)} | ${canonical(expectedColumns)}`,
    `raw ${canonical(row.raw)} | computed ${canonical(row.computed)} | ${canonical(columns)}`, ok)
}

async function rejectedCase(cookie, id, sent, body) {
  const before = markedCount()
  const res = await apply(cookie, body)
  const ok = res.status === 400 && markedCount() === before
  record(id, sent, 'HTTP 400 y no se guarda nada', `${describe(res)}${markedCount() === before ? ' · no se guardó' : ' · ¡SE GUARDÓ!'}`, ok)
}

async function statusCase(id, sent, expectedStatus, requests) {
  const statuses = []
  for (const run of requests) statuses.push((await run()).status)
  const ok = statuses.every((status) => status === expectedStatus)
  record(id, sent, `HTTP ${expectedStatus} en ${requests.length} llamadas`, `HTTP ${statuses.join(', ')}`, ok)
}

// ---------- corrida ----------
let restoreProfile = false
async function main() {
  const totalBefore = Number(psql('SELECT count(*) FROM student_assessments'))
  console.log(`Corrida ${RUN} · aplicaciones en la base antes: ${totalBefore}\n`)
  const psi = await login('psicologo')
  const psi2 = await login('psicologo2')

  console.log('— Catálogo —')
  const catalog = await call('GET', '/instruments', psi)
  const counts = {}
  for (const code of ['GAD7', 'PHQ9A', 'CRIES8', 'ASQA', 'ASSISTA']) {
    const detail = await call('GET', `/instruments/${code}/items`, psi)
    counts[code] = `${detail.json.items.length}${code === 'ASSISTA' ? `+${detail.json.substances.length} sust.` : ''}`
  }
  const critical = []
  for (const code of ['PHQ9A', 'ASQA']) {
    const detail = await call('GET', `/instruments/${code}/items`, psi)
    critical.push(...detail.json.items.filter((item) => item.isCritical).map((item) => `${code}·${item.itemNumber}`))
  }
  const catalogText = `${catalog.json.map((item) => item.code).join(', ')} · ítems ${Object.values(counts).join('/')} · críticos ${critical.join(', ')}`
  record('K1', 'GET /instruments y /items', 'GAD7, PHQ9A, CRIES8, ASQA, ASSISTA · ítems 7/9/8/5/7+7 sust. · críticos PHQ9A·9, ASQA·5', catalogText,
    catalogText === 'GAD7, PHQ9A, CRIES8, ASQA, ASSISTA · ítems 7/9/8/5/7+7 sust. · críticos PHQ9A·9, ASQA·5')

  console.log('\n— GAD-7 —')
  await scoredCase(psi, 'G1', 'GAD7', [0, 0, 0, 0, 0, 0, 0], 0, 'Mínima')
  await scoredCase(psi, 'G2', 'GAD7', [1, 1, 1, 1, 0, 0, 0], 4, 'Mínima')
  await scoredCase(psi, 'G3', 'GAD7', [1, 1, 1, 1, 1, 0, 0], 5, 'Leve')
  await scoredCase(psi, 'G4', 'GAD7', [2, 1, 1, 1, 1, 1, 2], 9, 'Leve')
  await scoredCase(psi, 'G5', 'GAD7', [2, 2, 2, 1, 1, 1, 1], 10, 'Moderada')
  await scoredCase(psi, 'G6', 'GAD7', [2, 2, 2, 2, 2, 2, 2], 14, 'Moderada')
  await scoredCase(psi, 'G7', 'GAD7', [3, 2, 2, 2, 2, 2, 2], 15, 'Grave')
  await scoredCase(psi, 'G8', 'GAD7', [3, 3, 3, 3, 3, 3, 3], 21, 'Grave', null, { functionalDifficulty: 1 })

  console.log('\n— PHQ-9A —')
  await scoredCase(psi, 'P1', 'PHQ9A', [0, 0, 0, 0, 0, 0, 0, 0, 0], 0, 'Sin depresión o mínima')
  await scoredCase(psi, 'P2', 'PHQ9A', [1, 1, 1, 1, 0, 0, 0, 0, 0], 4, 'Sin depresión o mínima')
  await scoredCase(psi, 'P3', 'PHQ9A', [1, 1, 1, 1, 1, 0, 0, 0, 0], 5, 'Depresión leve')
  await scoredCase(psi, 'P4', 'PHQ9A', [0, 0, 0, 0, 0, 0, 0, 0, 1], 1, 'Sin depresión o mínima', 'respondido con valor 1')
  await scoredCase(psi, 'P5', 'PHQ9A', [1, 1, 1, 1, 1, 1, 1, 1, 1], 9, 'Depresión leve', 'respondido con valor 1')
  await scoredCase(psi, 'P6', 'PHQ9A', [2, 2, 1, 1, 1, 1, 1, 1, 0], 10, 'Depresión moderada')
  await scoredCase(psi, 'P7', 'PHQ9A', [2, 2, 2, 2, 2, 2, 1, 1, 0], 14, 'Depresión moderada')
  await scoredCase(psi, 'P8', 'PHQ9A', [2, 2, 2, 2, 2, 2, 2, 1, 0], 15, 'Depresión moderadamente grave')
  await scoredCase(psi, 'P9', 'PHQ9A', [3, 3, 3, 2, 2, 2, 2, 2, 0], 19, 'Depresión moderadamente grave')
  await scoredCase(psi, 'P10', 'PHQ9A', [3, 3, 3, 3, 2, 2, 2, 2, 0], 20, 'Depresión grave')
  await scoredCase(psi, 'P11', 'PHQ9A', [3, 3, 3, 3, 3, 3, 3, 3, 3], 27, 'Depresión grave', 'respondido con valor 3')

  console.log('\n— CRIES-8 —')
  await criesCase(psi, 'C1', [0, 0, 0, 0, 0, 0, 0, 0], 0, 0, 0, 'Sin indicios clínicos de TEPT')
  await criesCase(psi, 'C2', [1, 3, 1, 3, 1, 3, 1, 3], 4, 12, 16, 'Sin indicios clínicos de TEPT')
  await criesCase(psi, 'C3', [5, 3, 5, 3, 1, 0, 0, 0], 11, 6, 17, 'Alto riesgo de Estrés Postraumático')
  await criesCase(psi, 'C4', [5, 0, 5, 0, 5, 0, 5, 0], 20, 0, 20, 'Alto riesgo de Estrés Postraumático')
  await criesCase(psi, 'C5', [5, 5, 5, 5, 5, 5, 5, 5], 20, 20, 40, 'Alto riesgo de Estrés Postraumático')

  console.log('\n— ASQ-A —')
  const immediate = 'RIESGO INMEDIATO'
  await scoredCase(psi, 'A1', 'ASQA', [0, 0, 0, 0, 0], null, 'Negativo')
  await scoredCase(psi, 'A2', 'ASQA', [1, 0, 0, 0, 0], null, 'Positivo')
  await scoredCase(psi, 'A3', 'ASQA', [0, 0, 0, 1, 0], null, 'Positivo')
  await scoredCase(psi, 'A4', 'ASQA', [0, 0, 0, 0, 1], null, 'RiesgoInmediato', immediate)
  await scoredCase(psi, 'A5', 'ASQA', [1, 1, 1, 1, 1], null, 'RiesgoInmediato', immediate)

  console.log('\n— ASSIST-A —')
  await assistCase(psi, 'S1', {}, {}, 'Sin uso reportado')
  await assistCase(psi, 'S2', { Tabaco: [1, 2, 3, 0, 5, 0, 0], Alcohol: [1, 2, 3, 0, 5, 0, 0] },
    { Tabaco: [10, 'Moderado'], Alcohol: [10, 'Bajo'] }, 'Moderado')
  await assistCase(psi, 'S3', { Alcohol: [1, 3, 3, 0, 5, 0, 0], Cannabis: [1, 0, 0, 0, 0, 3, 0], 'Cocaína': [1, 4, 0, 0, 0, 0, 0] },
    { Alcohol: [11, 'Moderado'], Cannabis: [3, 'Bajo'], 'Cocaína': [4, 'Moderado'] }, 'Moderado')
  await assistCase(psi, 'S4', { Alcohol: [1, 6, 6, 6, 8, 0, 0], Inhalantes: [1, 6, 6, 7, 8, 0, 0], 'Sedantes/Hipnóticos': [1, 0, 0, 0, 0, 0, 0] },
    { Alcohol: [26, 'Moderado'], Inhalantes: [27, 'Alto'], 'Sedantes/Hipnóticos': [0, 'Bajo'] }, 'Alto')
  await assistCase(psi, 'S5', { Alcohol: [1, 6, 6, 7, 8, 0, 0], 'Anfetaminas/Estimulantes': [1, 6, 6, 7, 8, 6, 6] },
    { Alcohol: [27, 'Alto'], 'Anfetaminas/Estimulantes': [39, 'Alto'] }, 'Alto')

  console.log('\n— Lo que se guarda en la base (forma del plan, 5.6) —')
  await storedCase(psi, 'J1', 'GAD-7 G5 con pregunta funcional = Muy (2)',
    { instrumentCode: 'GAD7', answers: answersOf([2, 2, 2, 1, 1, 1, 1]), functionalDifficulty: 2 },
    { 1: 2, 2: 2, 3: 2, 4: 1, 5: 1, 6: 1, 7: 1, functional: 2 }, { total: 10, level: 'Moderada' },
    { risk_level: 'Moderada', total_score: 10, critical_flag: false, traumatic_event: null })
  await storedCase(psi, 'J2', 'PHQ-9A P4',
    { instrumentCode: 'PHQ9A', answers: answersOf([0, 0, 0, 0, 0, 0, 0, 0, 1]) },
    { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 1 }, { total: 1, level: 'Sin depresión o mínima', item9_flag: true },
    { risk_level: 'Sin depresión o mínima', total_score: 1, critical_flag: true, traumatic_event: null })
  await storedCase(psi, 'J3', 'CRIES-8 C3',
    { instrumentCode: 'CRIES8', answers: answersOf([5, 3, 5, 3, 1, 0, 0, 0]), traumaticEvent: 'Caso de prueba' },
    { 1: 5, 2: 3, 3: 5, 4: 3, 5: 1, 6: 0, 7: 0, 8: 0 }, { intrusion: 11, evitacion: 6, total: 17, level: 'Alto riesgo de Estrés Postraumático' },
    { risk_level: 'Alto riesgo de Estrés Postraumático', total_score: 17, critical_flag: false, traumatic_event: 'Caso de prueba' })
  await storedCase(psi, 'J4', 'ASQ-A A4',
    { instrumentCode: 'ASQA', answers: answersOf([0, 0, 0, 0, 1]) },
    { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 }, { result: 'RiesgoInmediato', immediate_risk: true },
    { risk_level: 'RiesgoInmediato', total_score: null, critical_flag: true, traumatic_event: null })
  await storedCase(psi, 'J5', 'ASSIST-A S2',
    { instrumentCode: 'ASSISTA', substanceAnswers: substanceAnswers({ Tabaco: [1, 2, 3, 0, 5, 0, 0], Alcohol: [1, 2, 3, 0, 5, 0, 0] }) },
    Object.fromEntries(SUBSTANCES.map((name) => [name, ['Tabaco', 'Alcohol'].includes(name)
      ? { P1: 1, P2: 2, P3: 3, P4: 0, P5: 5, P6: 0, P7: 0 } : { P1: 0 }])),
    Object.fromEntries(SUBSTANCES.map((name) => [name, name === 'Tabaco' ? { score: 10, level: 'Moderado' }
      : name === 'Alcohol' ? { score: 10, level: 'Bajo' } : { score: 0, level: 'Sin uso reportado' }])),
    { risk_level: 'Moderado', total_score: null, critical_flag: false, traumatic_event: null })

  console.log('\n— Errores y reglas de la API —')
  await rejectedCase(psi, 'E1', 'GAD-7 con 6 respuestas', { instrumentCode: 'GAD7', answers: answersOf([1, 1, 1, 1, 1, 1]) })
  await rejectedCase(psi, 'E2', 'GAD-7 con un valor 4', { instrumentCode: 'GAD7', answers: answersOf([4, 0, 0, 0, 0, 0, 0]) })
  await rejectedCase(psi, 'E3', 'CRIES-8 con un valor 2', { instrumentCode: 'CRIES8', answers: answersOf([2, 0, 0, 0, 0, 0, 0, 0]), traumaticEvent: 'Caso de prueba' })
  await rejectedCase(psi, 'E4', 'CRIES-8 sin evento traumático', { instrumentCode: 'CRIES8', answers: answersOf([0, 0, 0, 0, 0, 0, 0, 0]) })
  await rejectedCase(psi, 'E5', 'ASQ-A con un valor 2', { instrumentCode: 'ASQA', answers: answersOf([2, 0, 0, 0, 0]) })
  const e6 = substanceAnswers({}); e6.Tabaco = { P1: 0, P2: 2 }
  await rejectedCase(psi, 'E6', 'ASSIST-A Tabaco P1 = 0 con P2 = 2', { instrumentCode: 'ASSISTA', substanceAnswers: e6 })
  const e7 = substanceAnswers({ Alcohol: [1, 2, 3, 0, 5, 0, 0] }); delete e7.Alcohol.P3
  await rejectedCase(psi, 'E7', 'ASSIST-A Alcohol P1 = 1 sin P3', { instrumentCode: 'ASSISTA', substanceAnswers: e7 })
  await rejectedCase(psi, 'E8', 'ASSIST-A con P2 = 1', { instrumentCode: 'ASSISTA', substanceAnswers: substanceAnswers({ Alcohol: [1, 1, 0, 0, 0, 0, 0] }) })
  const e9 = substanceAnswers({}); delete e9.Inhalantes
  await rejectedCase(psi, 'E9', 'ASSIST-A sin Inhalantes', { instrumentCode: 'ASSISTA', substanceAnswers: e9 })
  await rejectedCase(psi, 'E10', 'instrumentCode inexistente', { instrumentCode: 'XYZ', answers: answersOf([0]) })
  await rejectedCase(psi, 'E11', 'alumno dado de baja', { instrumentCode: 'GAD7', studentId: BAJA, answers: answersOf([0, 0, 0, 0, 0, 0, 0]) })

  // E12: una cita de otro psicólogo. psicologo2 manda una cita de Ana que es de psicologo.
  const foreignAppointment = psql(`SELECT id FROM appointments WHERE psychologist_id = '${PSI}' AND student_id = '${ANA}' AND status <> 'Cancelled' ORDER BY scheduled_at LIMIT 1`)
  await rejectedCase(psi2, 'E12', 'psicologo2 con una cita de psicologo', { instrumentCode: 'GAD7', appointmentId: foreignAppointment, answers: answersOf([0, 0, 0, 0, 0, 0, 0]) })
  // Control de E12: la misma cita sí la acepta su dueño.
  const own = await apply(psi, { instrumentCode: 'GAD7', appointmentId: foreignAppointment, answers: answersOf([0, 0, 0, 0, 0, 0, 0]) })
  record('E12b', 'psicologo con su propia cita', 'HTTP 201 con appointmentId de la cita', `HTTP ${own.status} · appointmentId ${own.json?.appointmentId}`,
    own.status === 201 && own.json.appointmentId === foreignAppointment)

  const requestId = randomUUID()
  const first = await apply(psi, { instrumentCode: 'GAD7', answers: answersOf([1, 1, 1, 1, 1, 1, 1]) }, requestId)
  const second = await apply(psi, { instrumentCode: 'GAD7', answers: answersOf([1, 1, 1, 1, 1, 1, 1]) }, requestId)
  const rows = Number(psql(`SELECT count(*) FROM student_assessments WHERE request_id = '${requestId}'`))
  record('E13', 'mismo requestId dos veces', '1.º HTTP 201, 2.º HTTP 200 con el mismo id, 1 fila',
    `1.º HTTP ${first.status}, 2.º HTTP ${second.status}, ${first.json?.id === second.json?.id ? 'mismo id' : 'ids distintos'}, ${rows} fila(s)`,
    first.status === 201 && second.status === 200 && first.json.id === second.json.id && rows === 1)

  const foreign = await call('GET', `/assessments/${first.json.id}`, psi2)
  const mine = await call('GET', `/assessments/${first.json.id}`, psi)
  record('E14', 'psicologo2 pide una aplicación de psicologo', 'HTTP 404 (y su dueño la ve con 200)',
    `HTTP ${foreign.status} · dueño HTTP ${mine.status}`, foreign.status === 404 && mine.status === 200)

  const endpoints = (cookie) => [
    () => call('GET', '/instruments', cookie),
    () => call('GET', '/instruments/GAD7/items', cookie),
    () => call('POST', '/assessments/apply', cookie, { requestId: randomUUID(), instrumentCode: 'GAD7', studentId: ANA, answers: answersOf([0, 0, 0, 0, 0, 0, 0]), notes: MARK }),
    () => call('GET', '/assessments/recent', cookie),
    () => call('GET', `/assessments/${first.json.id}`, cookie),
  ]
  await statusCase('E15a', 'alumno en los 5 endpoints', 403, endpoints(await login('alumno')))
  await statusCase('E15b', 'admin en los 5 endpoints', 403, endpoints(await login('admin')))
  await statusCase('E16', 'sin sesión en los 5 endpoints', 401, endpoints(null))

  restoreProfile = true
  psql(`UPDATE psychologists SET is_active = false WHERE person_id = '${PSI}'`)
  const noProfile = await call('GET', '/instruments', psi)
  psql(`UPDATE psychologists SET is_active = true WHERE person_id = '${PSI}'`)
  restoreProfile = false
  const restored = psql(`SELECT is_active FROM psychologists WHERE person_id = '${PSI}'`)
  record('E17', 'ficha de psicologo con is_active = false', 'HTTP 404 «…ficha de psicólogo vigente.» y ficha restaurada',
    `${describe(noProfile)} · ficha restaurada: ${restored === 't' ? 'sí' : 'NO'}`, noProfile.status === 404 && restored === 't')

  const missing = await call('GET', '/instruments/XYZ/items', psi)
  record('E18', 'GET /instruments/XYZ/items', 'HTTP 404', describe(missing), missing.status === 404)

  const recent = await call('GET', '/assessments/recent', psi)
  record('R1', 'GET /assessments/recent', 'HTTP 200, máximo 20, la más nueva primero',
    `HTTP ${recent.status}, ${recent.json.length} filas, ${recent.json.every((item, index, list) => index === 0 || list[index - 1].appliedAt >= item.appliedAt) ? 'ordenadas' : 'DESORDENADAS'}`,
    recent.status === 200 && recent.json.length <= 20 && recent.json.every((item, index, list) => index === 0 || list[index - 1].appliedAt >= item.appliedAt))

  return totalBefore
}

let totalBefore = null
try {
  totalBefore = await main()
} catch (error) {
  console.error(`\nERROR: ${error.message}`)
  process.exitCode = 1
} finally {
  if (restoreProfile) {
    psql(`UPDATE psychologists SET is_active = true WHERE person_id = '${PSI}'`)
    console.log('Ficha de psicologo restaurada tras el error.')
  }
  // Limpieza: solo las filas de esta corrida (por id y por marca).
  const ids = [...created].map((id) => `'${id}'`).join(',')
  const deleted = ids ? psql(`WITH gone AS (DELETE FROM student_assessments WHERE notes = '${MARK}' AND id IN (${ids}) RETURNING 1) SELECT count(*) FROM gone`) : '0'
  const leftovers = psql(`SELECT count(*) FROM student_assessments WHERE notes = '${MARK}'`)
  const totalAfter = psql('SELECT count(*) FROM student_assessments')
  const failed = results.filter((item) => !item.ok)
  console.log(`\nLimpieza: ${deleted} filas de esta corrida borradas · marcadas restantes: ${leftovers} · aplicaciones antes/después: ${totalBefore ?? '?'} / ${totalAfter}`)
  console.log(`Resultado: ${results.length - failed.length} OK, ${failed.length} FALLA${failed.length ? ` (${failed.map((item) => item.id).join(', ')})` : ''}`)
  if (failed.length) process.exitCode = 1
}
