import { jsPDF } from 'jspdf'
import { dayKeyOf, formatLongDate, formatTimeRange, statusLabels } from '../../appointments'
import { shortName } from '../../screenings'
import { formatDateTime, riskLabel } from '../../student-assessments'
import type { PatientRecord, RecordTimelineItem } from '../types/record'

// PDF del expediente (Fase 5, etapa 3). Se arma en el navegador con los MISMOS datos de la pantalla;
// no hay otra petición ni otra lógica: el grupo, el "por qué" y las alertas vienen del servidor.
// Blanco y negro, más el rojo de alerta tomado del token --color-danger-strong del tema claro (P-6).

const FOOTER = 'Documento confidencial. Resultado de tamizaje, no diagnóstico'
const MARGIN = 18
const LINE = 5.2

// Las fuentes estándar de jsPDF solo traen el juego de caracteres de Windows (acentos y ñ sí).
// Los pocos símbolos fuera de ese juego que usa el sistema se cambian por equivalentes.
const printable = (text: string): string => text.replaceAll('→', '->').replaceAll('✓', '').replaceAll('≥', '>=').replaceAll('≤', '<=')

// Valor de un token en el tema CLARO (regla :root de global.css), aunque la pantalla esté en oscuro.
function lightToken(name: string): string {
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList
    try { rules = sheet.cssRules } catch { continue }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule && rule.selectorText === ':root') {
        const value = rule.style.getPropertyValue(name).trim()
        if (value) return value
      }
    }
  }
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

function groupText(record: PatientRecord): string {
  const c = record.classification
  if (!c.group) return c.incomplete ? 'Sin grupo · tamizaje incompleto' : 'Sin grupo'
  return `Grupo ${c.group}${c.label ? ` · ${c.label}` : ''}${c.incomplete ? ' · incompleto' : ''}`
}

function timelineLines(item: RecordTimelineItem): { title: string; lines: string[]; critical: boolean } {
  if (item.screening) {
    const s = item.screening
    return {
      title: `Tamizaje · ${formatDateTime(item.at)}`,
      lines: [
        `${s.semester ? `Semestre ${s.semester} · ` : ''}Importado por ${s.importedBy}`,
        ...s.instruments.map((i) => `${shortName(i.code)}: ${riskLabel(i.riskLevel)}${i.totalScore !== null ? `, puntaje ${i.totalScore}` : ''}${i.criticalFlag ? ' · ALERTA CRÍTICA' : ''}`),
      ],
      critical: s.instruments.some((i) => i.criticalFlag),
    }
  }
  if (item.assessment) {
    const a = item.assessment
    return {
      title: `Aplicado en consulta · ${formatDateTime(item.at)}`,
      lines: [`${shortName(a.code)}: ${riskLabel(a.riskLevel)}${a.totalScore !== null ? `, puntaje ${a.totalScore}` : ''}${a.criticalFlag ? ' · ALERTA CRÍTICA' : ''}`],
      critical: a.criticalFlag,
    }
  }
  const c = item.appointment!
  return {
    title: `Cita · ${capitalize(formatLongDate(dayKeyOf(c.scheduledAt)))} · ${formatTimeRange(c.scheduledAt, c.durationMin)}`,
    lines: [`${statusLabels[c.status]} · ${c.reason}`, ...(c.notes ? [`Notas: ${c.notes}`] : [])],
    critical: false,
  }
}

export function buildRecordPdf(record: PatientRecord): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const red = lightToken('--color-danger-strong')
  const black = lightToken('--color-text-primary')
  const width = doc.internal.pageSize.getWidth() - MARGIN * 2
  const bottom = doc.internal.pageSize.getHeight() - 22
  let y = MARGIN

  const ensure = (height: number): void => {
    if (y + height <= bottom) return
    doc.addPage()
    y = MARGIN
  }
  const write = (text: string, options: { size?: number; bold?: boolean; color?: string; indent?: number } = {}): void => {
    doc.setFont('helvetica', options.bold ? 'bold' : 'normal')
    doc.setFontSize(options.size ?? 10)
    doc.setTextColor(options.color ?? black)
    const lines = doc.splitTextToSize(printable(text), width - (options.indent ?? 0)) as string[]
    const step = (options.size ?? 10) * 0.45 + 0.8
    for (const line of lines) {
      ensure(step)
      doc.text(line, MARGIN + (options.indent ?? 0), y)
      y += step
    }
  }
  const heading = (text: string): void => {
    y += 3
    ensure(12)
    write(text, { size: 12.5, bold: true })
    doc.setDrawColor(black)
    doc.setLineWidth(0.2)
    doc.line(MARGIN, y - 3, MARGIN + width, y - 3)
    y += 1.5
  }

  // Encabezado.
  write('Departamento de Psicología · TecNM Campus Monclova', { size: 13, bold: true })
  write('Expediente del alumno · Documento confidencial', { size: 11 })
  write(`Generado el ${formatDateTime(record.generatedAt)} por ${record.generatedBy}`, { size: 9 })
  y += 2

  // Alertas críticas: al inicio, en un recuadro rojo. Nunca se omiten.
  const criticals = record.classification.reasons.filter((reason) => reason.kind === 'CriticalAlert')
  if (record.hasCriticalAlert) {
    doc.setFontSize(10)
    const body = criticals.flatMap((reason) => doc.splitTextToSize(printable(`• ${reason.text}`), width - 8) as string[])
    // Alto real: margen superior, título (11 pt) y cada renglón (10 pt), con el mismo paso que usa write().
    const boxHeight = 2 + (11 * 0.45 + 0.8) + body.length * (10 * 0.45 + 0.8) + 3
    ensure(boxHeight + 4)
    doc.setDrawColor(red)
    doc.setLineWidth(0.8)
    doc.rect(MARGIN, y, width, boxHeight)
    y += 6.5
    write(`ALERTA CRÍTICA REGISTRADA (${criticals.length})`, { size: 11, bold: true, color: red, indent: 4 })
    for (const line of body) write(line, { color: red, indent: 4 })
    y += 4
  }

  heading('Datos del alumno')
  const s = record.student
  write(`Matrícula: ${s.studentNumber}`)
  write(`Nombre: ${s.name}`)
  write(`Carrera: ${s.programName}`)
  write(`Correo institucional: ${s.institutionalEmail}`)
  write(`Semestre (último tamizaje): ${s.latestSemester ?? 'No registrado'}`)

  heading('Grupo de atención')
  write(groupText(record), { bold: true })
  if (record.classification.suggestedAction) write(`Acción sugerida: ${record.classification.suggestedAction}`)
  if (record.classification.incomplete)
    write(`Tamizaje incompleto: faltan ${record.classification.missing.map(shortName).join(', ')}. El grupo puede cambiar cuando se apliquen.`)
  write('Por qué:', { bold: true })
  for (const reason of record.classification.reasons)
    write(`• ${reason.text}${reason.decisive ? ' (decide el grupo)' : ''}`, { indent: 3, color: reason.kind === 'CriticalAlert' ? red : black })
  write('Las aplicaciones en consulta solo las ve quien las aplicó; otro psicólogo puede ver un grupo distinto.', { size: 9 })

  heading('Historial (de lo más reciente a lo más antiguo)')
  if (record.timeline.length === 0) write('Sin registros.')
  for (const item of record.timeline) {
    const entry = timelineLines(item)
    ensure(LINE * 2)
    write(entry.title, { bold: true })
    for (const line of entry.lines) write(line, { indent: 4, color: entry.critical && line.includes('ALERTA') ? red : black })
    y += 1.5
  }

  // Pie en todas las páginas.
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    const footerY = doc.internal.pageSize.getHeight() - 12
    doc.setDrawColor(black)
    doc.setLineWidth(0.2)
    doc.line(MARGIN, footerY - 5, MARGIN + width, footerY - 5)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(black)
    doc.text(FOOTER, MARGIN, footerY)
    doc.text(`Página ${page} de ${pages}`, MARGIN + width, footerY, { align: 'right' })
  }
  return doc
}

// Nombre con la matrícula, nunca con el nombre del alumno.
export function recordFileName(record: PatientRecord): string {
  return `expediente-${record.student.studentNumber}-${dayKeyOf(record.generatedAt)}.pdf`
}

export function exportRecordPdf(record: PatientRecord): void {
  buildRecordPdf(record).save(recordFileName(record))
}
