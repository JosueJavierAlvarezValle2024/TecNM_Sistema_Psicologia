// Pruebas de la Fase 5 reducida (contadores del panel y expediente del alumno) contra la API REAL.
// Casos R1–R14 de specs/patient-records.spec.md; imprime esperado contra obtenido, caso por caso.
//
// Uso (con los contenedores arriba y el CSV demo importado):   node scripts/smoke/patient-records-cases.mjs
// Variables opcionales: API_URL, DB_CONTAINER, DEMO_PASSWORD (igual que los otros scripts).
//
// Datos: solo LEE los datos demo (alumnos ficticios …999… y I20260001 Ana Sofía López).
// Lo único que cambia es la ficha de psicologo2 (se desactiva para probar el 404 y se restaura;
// se confirma con una consulta, también si el script falla a medias).
import { execFileSync } from 'node:child_process'

const API = process.env.API_URL ?? 'https://localhost:6120/api'
const DB = process.env.DB_CONTAINER ?? 'tecnm-identity-postgres'
const PASSWORD = process.env.DEMO_PASSWORD ?? 'TecNM-Demo-2026!'
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname)) { console.error('Este script solo se ejecuta contra localhost.'); process.exit(1) }
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const results = []
let psi2Deactivated = false

function psql(sql) { return execFileSync('docker', ['exec', DB, 'sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1 -c "$1"', 'sh', sql], { encoding: 'utf8' }).trim() }
const idOf = (username) => psql(`SELECT person_id FROM users WHERE username = '${username}'`)
const studentId = (number) => psql(`SELECT person_id FROM students WHERE student_number = '${number}'`)

async function login(username) {
  const res = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) })
  if (res.status !== 200) throw new Error(`No se pudo iniciar sesión como ${username} (HTTP ${res.status}).`)
  return res.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ')
}
async function get(url, cookie) {
  const res = await fetch(`${API}${url}`, { headers: cookie ? { Cookie: cookie } : {} })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { status: res.status, data }
}
function record(id, situation, expected, obtained, ok) {
  results.push({ id, ok })
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${id.padEnd(4)} ${situation}\n${' '.repeat(11)}esperado: ${expected}\n${' '.repeat(11)}obtenido: ${obtained}`)
}
const kinds = (timeline) => timeline.reduce((acc, item) => ({ ...acc, [item.kind]: (acc[item.kind] ?? 0) + 1 }), {})
const isSortedDesc = (timeline) => timeline.every((item, i) => i === 0 || new Date(timeline[i - 1].at) >= new Date(item.at))

try {
  const PSI = idOf('psicologo'), PSI2 = idOf('psicologo2')
  const REGINA = studentId('E25999005'), ANA = studentId('I20260001')
  if (!REGINA || !ANA) throw new Error('Faltan los alumnos demo E25999005 o I20260001: importa docs/templates/tamizaje-demo.csv.')
  const psi = await login('psicologo'), psi2 = await login('psicologo2')

  // R1–R3: contadores del panel.
  const summary = await get('/screenings/summary', psi)
  const s = summary.data
  record('R1', 'Panel de psicologo: GET /screenings/summary', 'HTTP 200 con totalStudents, criticalStudents y groups A, B, C, D, none',
    `HTTP ${summary.status} · ${JSON.stringify(s)}`,
    summary.status === 200 && ['A', 'B', 'C', 'D', 'none'].every((g) => Number.isInteger(s.groups[g])) && Number.isInteger(s.criticalStudents))
  const listTotal = async (query) => (await get(`/screenings/students?limit=10&${query}`, psi)).data.total
  const pairs = [['critical=true', s.criticalStudents], ...['A', 'B', 'C', 'D', 'none'].map((g) => [`group=${g}`, s.groups[g]])]
  const compared = []
  for (const [query, value] of pairs) compared.push({ query, panel: value, lista: await listTotal(query) })
  record('R2', 'Cada contador es igual al total de la lista con ese filtro', 'panel = lista en los 6 filtros',
    compared.map((c) => `${c.query}: ${c.panel}/${c.lista}`).join(' · '), compared.every((c) => c.panel === c.lista))
  const sumGroups = Object.values(s.groups).reduce((a, b) => a + b, 0), all = await listTotal('')
  record('R3', 'Suma de grupos = alumnos en la lista', `${all}`, `suma ${sumGroups} · totalStudents ${s.totalStudents}`, sumGroups === all && s.totalStudents === all)

  // R4–R7: expediente de Regina (alerta crítica en el tamizaje) con psicologo.
  const rec = await get(`/patients/${REGINA}/record`, psi)
  const detail = await get(`/screenings/students/${REGINA}`, psi)
  const r = rec.data
  record('R4', 'Expediente de E25999005 con psicologo', 'HTTP 200; mismo grupo y "por qué" que el detalle de Tamizajes; alerta crítica marcada',
    `HTTP ${rec.status} · grupo ${r?.classification?.group} · hasCriticalAlert ${r?.hasCriticalAlert} · por qué igual: ${JSON.stringify(r?.classification) === JSON.stringify(detail.data?.classification)}`,
    rec.status === 200 && JSON.stringify(r.classification) === JSON.stringify(detail.data.classification) && r.hasCriticalAlert === true
      && r.classification.reasons.some((x) => x.kind === 'CriticalAlert'))
  const again = await get(`/patients/${REGINA}/record`, psi)
  record('R5', 'Historial en orden cronológico (lo más reciente primero) y estable', 'ordenado y la segunda consulta da el mismo orden',
    `ordenado: ${isSortedDesc(r.timeline)} · mismo orden: ${JSON.stringify(r.timeline) === JSON.stringify(again.data.timeline)} · ${r.timeline.length} entradas`,
    isSortedDesc(r.timeline) && JSON.stringify(r.timeline) === JSON.stringify(again.data.timeline))
  const expected = {
    Screening: Number(psql(`SELECT count(*) FROM screening_submissions WHERE student_id = '${REGINA}'`)),
    ManualAssessment: Number(psql(`SELECT count(*) FROM student_assessments WHERE student_id = '${REGINA}' AND source = 'Manual' AND psychologist_id = '${PSI}'`)),
    Appointment: Number(psql(`SELECT count(*) FROM appointments WHERE student_id = '${REGINA}' AND psychologist_id = '${PSI}'`)),
  }
  const got = kinds(r.timeline)
  record('R6', 'Entradas del historial = lo que psicologo puede ver en la base', JSON.stringify(expected),
    JSON.stringify({ Screening: got.Screening ?? 0, ManualAssessment: got.ManualAssessment ?? 0, Appointment: got.Appointment ?? 0 }),
    ['Screening', 'ManualAssessment', 'Appointment'].every((k) => (got[k] ?? 0) === expected[k]))
  const rec2 = await get(`/patients/${REGINA}/record`, psi2)
  const appts2 = Number(psql(`SELECT count(*) FROM appointments WHERE student_id = '${REGINA}' AND psychologist_id = '${PSI2}'`))
  const k2 = kinds(rec2.data?.timeline ?? [])
  record('R7', 'psicologo2 en el mismo expediente: solo sus citas, ninguna de psicologo',
    `HTTP 200 · ${expected.Screening} tamizajes · ${appts2} citas · todas de psicologo2`,
    `HTTP ${rec2.status} · ${k2.Screening ?? 0} tamizajes · ${k2.Appointment ?? 0} citas`,
    rec2.status === 200 && (k2.Screening ?? 0) === expected.Screening && (k2.Appointment ?? 0) === appts2 && expected.Appointment > 0)

  // R8: Ana solo tiene aplicaciones en consulta de psicologo (y citas de psicologo): psicologo2 no ve nada de ella.
  const anaPsi = await get(`/patients/${ANA}/record`, psi), anaPsi2 = await get(`/patients/${ANA}/record`, psi2)
  const anaManual = Number(psql(`SELECT count(*) FROM student_assessments WHERE student_id = '${ANA}' AND source = 'Manual' AND psychologist_id = '${PSI}'`))
  const anaAppts2 = Number(psql(`SELECT count(*) FROM appointments WHERE student_id = '${ANA}' AND psychologist_id = '${PSI2}'`))
  const anaShared = Number(psql(`SELECT count(*) FROM screening_submissions WHERE student_id = '${ANA}'`))
  const kAna = kinds(anaPsi.data?.timeline ?? [])
  record('R8', 'Aplicaciones en consulta: solo las ve su dueño (Ana, I20260001)',
    `psicologo: 200 con ${anaManual} aplicaciones · psicologo2: ${anaShared + anaAppts2 === 0 ? '404' : '200 sin aplicaciones de psicologo'}`,
    `psicologo: ${anaPsi.status} con ${kAna.ManualAssessment ?? 0} aplicaciones · psicologo2: ${anaPsi2.status} ${anaPsi2.data?.message ?? ''}`,
    anaPsi.status === 200 && (kAna.ManualAssessment ?? 0) === anaManual
      && (anaShared + anaAppts2 === 0 ? anaPsi2.status === 404 : !(anaPsi2.data?.timeline ?? []).some((x) => x.kind === 'ManualAssessment')))

  // R9–R12: errores.
  const missing = await get('/patients/00000000-0000-0000-0000-000000000000/record', psi)
  record('R9', 'Expediente de un alumno que no existe', 'HTTP 404 "No se encontró el alumno."', `HTTP ${missing.status} ${missing.data?.message ?? ''}`,
    missing.status === 404 && missing.data?.message === 'No se encontró el alumno.')
  const anon = [(await get('/screenings/summary')).status, (await get(`/patients/${REGINA}/record`)).status]
  record('R10', 'Sin sesión', 'HTTP 401 en panel y expediente', anon.join(', '), anon.every((x) => x === 401))
  const statuses = async (cookie) => [(await get('/screenings/summary', cookie)).status, (await get(`/patients/${REGINA}/record`, cookie)).status]
  const asStudent = await statuses(await login('alumno')), asAdmin = await statuses(await login('admin'))
  record('R11', 'Alumno y administrador', 'HTTP 403 en panel y expediente', `alumno ${asStudent.join(', ')} · admin ${asAdmin.join(', ')}`,
    [...asStudent, ...asAdmin].every((x) => x === 403))
  psql(`UPDATE psychologists SET is_active = false WHERE person_id = '${PSI2}'`); psi2Deactivated = true
  const noProfile = await Promise.all([get('/screenings/summary', psi2), get(`/patients/${REGINA}/record`, psi2)])
  psql(`UPDATE psychologists SET is_active = true WHERE person_id = '${PSI2}'`); psi2Deactivated = false
  const restored = psql(`SELECT is_active FROM psychologists WHERE person_id = '${PSI2}'`)
  record('R12', 'Psicólogo sin ficha vigente (psicologo2 desactivado y restaurado)', 'HTTP 404 con el mensaje de ficha; ficha restaurada',
    `${noProfile.map((x) => `${x.status} ${x.data?.message}`).join(' · ')} · is_active = ${restored}`,
    noProfile.every((x) => x.status === 404 && x.data?.message === 'La cuenta no tiene una ficha de psicólogo vigente.') && restored === 't')

  // R13–R14: sin regresión en el detalle de Tamizajes (Fase 3B/4).
  const anaDetail = await get(`/screenings/students/${ANA}`, psi), anaDetail2 = await get(`/screenings/students/${ANA}`, psi2)
  record('R13', 'Detalle de Tamizajes sin cambios: Ana con psicologo 200, con psicologo2 404 (como antes)',
    `200 · ${anaShared === 0 ? 404 : 200}`, `${anaDetail.status} · ${anaDetail2.status}`, anaDetail.status === 200 && anaDetail2.status === (anaShared === 0 ? 404 : 200))
  const generated = r.generatedBy, name = psql(`SELECT concat_ws(' ', first_name, last_name, second_last_name) FROM people WHERE id = '${PSI}'`)
  record('R14', 'El expediente trae quién lo consulta (para el PDF)', name, generated, generated === name)
} catch (error) {
  console.error('ERROR:', error.message)
  results.push({ id: 'ERROR', ok: false })
} finally {
  if (psi2Deactivated) psql(`UPDATE psychologists SET is_active = true WHERE person_id = '${idOf('psicologo2')}'`)
  console.log(`\npsicologo2 activo: ${psql(`SELECT p.is_active FROM psychologists p JOIN users u ON u.person_id = p.person_id WHERE u.username = 'psicologo2'`)}`)
  const ok = results.filter((x) => x.ok).length
  console.log(`Resultado: ${ok} OK de ${results.length}`)
  process.exit(ok === results.length ? 0 : 1)
}
