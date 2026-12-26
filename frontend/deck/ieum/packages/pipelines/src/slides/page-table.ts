/**
 * The table element of a page spec: what a model may write (shorthand cells, one
 * header style, one band color) and the one full form it is expanded to. The full
 * form parses to itself, so a stored sample is exactly what the builder draws.
 */
import { asRecord, normColor } from './page-effects'
import type { SpecParagraph } from './page-spec'

export const TABLE_MAX_ROWS = 20
export const TABLE_MAX_COLS = 12
const PAD_X_DEFAULT = 12
const VALIGNS = ['top', 'middle', 'bottom'] as const

export interface SpecTableCell {
  paragraphs: SpecParagraph[]
  fill?: string
  valign: (typeof VALIGNS)[number]
}

export interface SpecTableRule {
  color: string
  widthPt: number
  /** a line under every row, or only under the last one */
  where: 'all' | 'bottom'
}

export interface SpecTable {
  type: 'table'
  x: number
  y: number
  w: number
  h: number
  /** px; they add up to `w` */
  colWidths: number[]
  /** px; they add up to `h`. A row grows when its text needs more. */
  rowHeights: number[]
  /** every row holds one cell per column */
  rows: SpecTableCell[][]
  /** the first row is a header row */
  headerRow?: boolean
  rule?: SpecTableRule
  /** left and right cell padding in px */
  padX: number
}

interface TableParseContext {
  base: { x: number; y: number; w: number; h: number }
  /** the spec's own paragraph validation (sizes, colors, fonts) */
  paragraphs: (raw: unknown) => SpecParagraph[]
  warn: (message: string) => void
}

function finite(v: unknown): number | undefined {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined
}

/** `raw` as `count` positive sizes that add up to `total` (kept as written when they already do). */
function tracks(raw: unknown, count: number, total: number): number[] {
  const given = Array.isArray(raw) ? raw.slice(0, count).map(finite) : []
  const known = given.filter((n): n is number => n !== undefined && n > 0)
  // a missing size takes the average of the written ones
  const fallback = known.length ? known.reduce((a, b) => a + b, 0) / known.length : total / count
  const sizes = Array.from({ length: count }, (_, i) => {
    const n = given[i]
    return n !== undefined && n > 0 ? n : fallback
  })
  const sum = sizes.reduce((a, b) => a + b, 0)
  if (Math.abs(sum - total) < 0.5) return sizes
  return sizes.map((n) => Math.round(((n * total) / sum) * 100) / 100)
}

const RUN_KEYS = ['sizePt', 'bold', 'italic', 'color', 'font', 'letterSpacingPt'] as const

/** The parsed table, or null when it holds no text. */
export function parseTable(el: Record<string, unknown>, ctx: TableParseContext): SpecTable | null {
  const rawRows = (Array.isArray(el.rows) ? el.rows : []).filter((r): r is unknown[] =>
    Array.isArray(r),
  )
  if (rawRows.length > TABLE_MAX_ROWS)
    ctx.warn(`table row cap ${TABLE_MAX_ROWS} reached; the rest were dropped`)
  const kept = rawRows.slice(0, TABLE_MAX_ROWS)
  const widest = Math.max(0, ...kept.map((r) => r.length))
  if (widest > TABLE_MAX_COLS)
    ctx.warn(`table column cap ${TABLE_MAX_COLS} reached; the rest were dropped`)
  const cols = Math.min(widest, TABLE_MAX_COLS)
  if (cols === 0) return null
  if (kept.some((r) => r.length !== widest)) ctx.warn('table rows differ in length; padded')

  const header = asRecord(el.header)
  const hasHeader = el.headerRow === true || el.header === true || Object.keys(header).length > 0
  const bandFill = normColor(el.bandFill)

  const rows = kept.map((row, r) => {
    const own = hasHeader && r === 0 ? { ...el, ...header } : el
    const rowFill =
      hasHeader && r === 0
        ? normColor(header.fill)
        : (hasHeader ? r : r + 1) % 2 === 0
          ? bandFill
          : undefined
    return Array.from({ length: cols }, (_, c): SpecTableCell => {
      const raw = row[c]
      const cell =
        typeof raw === 'string' || typeof raw === 'number' ? { text: String(raw) } : asRecord(raw)
      const style = { ...own, ...cell }
      const run: Record<string, unknown> = { text: typeof cell.text === 'string' ? cell.text : '' }
      for (const key of RUN_KEYS) if (style[key] !== undefined) run[key] = style[key]
      const paragraphs = ctx.paragraphs(
        Array.isArray(cell.paragraphs)
          ? cell.paragraphs
          : [{ align: style.align, lineSpacingPct: style.lineSpacingPct, runs: [run] }],
      )
      const fill = normColor(cell.fill) ?? rowFill
      return {
        paragraphs: paragraphs.length ? paragraphs : [{ runs: [{ text: '' }] }],
        ...(fill ? { fill } : {}),
        valign: VALIGNS.find((v) => v === style.valign) ?? 'middle',
      }
    })
  })
  if (
    !rows.some((row) =>
      row.some((c) => c.paragraphs.some((p) => p.runs.some((r) => r.text.trim()))),
    )
  )
    return null

  const rule = asRecord(el.rule)
  const ruleColor = normColor(rule.color)
  const padX = finite(el.padX)
  return {
    type: 'table',
    ...ctx.base,
    colWidths: tracks(el.colWidths, cols, ctx.base.w),
    rowHeights: tracks(el.rowHeights, rows.length, ctx.base.h),
    rows,
    ...(hasHeader ? { headerRow: true } : {}),
    ...(ruleColor
      ? {
          rule: {
            color: ruleColor,
            widthPt: Math.min(Math.max(finite(rule.widthPt) ?? 0.75, 0.25), 24),
            where: rule.where === 'bottom' ? ('bottom' as const) : ('all' as const),
          },
        }
      : {}),
    padX: padX === undefined ? PAD_X_DEFAULT : Math.min(Math.max(padX, 0), 80),
  }
}
