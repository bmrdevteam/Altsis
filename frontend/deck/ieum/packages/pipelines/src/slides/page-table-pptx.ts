/** Draws a spec table as a native PowerPoint table (a:tbl) with explicit cell formatting. */
import {
  appendRawElements,
  buildTableGridXml,
  type OpenedPptx,
  type Paragraph,
  type Slide,
} from '@genoffice/pptx-engine'
import type { SpecParagraph } from './page-spec'
import type { SpecTable } from './page-table'

const PAD_Y_PX = 4
const ANCHOR = { top: 't', middle: 'ctr', bottom: 'b' } as const

function solidFill(color: string): string {
  const alpha = color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1
  const rgb = color.slice(1, 7).toUpperCase()
  return alpha < 1
    ? `<a:solidFill><a:srgbClr val="${rgb}"><a:alpha val="${Math.round(alpha * 100000)}"/></a:srgbClr></a:solidFill>`
    : `<a:solidFill><a:srgbClr val="${rgb}"/></a:solidFill>`
}

/**
 * Appends the table to the only slide and returns that slide: the engine reparses it,
 * so the caller's slide object is stale afterwards.
 */
export function addSpecTable(
  opened: OpenedPptx,
  table: SpecTable,
  toEmu: (px: number) => number,
  emuPerPt: number,
  toParagraphs: (paragraphs: SpecParagraph[]) => Paragraph[],
): Slide {
  const padX = toEmu(table.padX)
  const padY = toEmu(PAD_Y_PX)
  const cols = table.colWidths.length
  const last = table.rows.length - 1
  let index = 0
  const xml = buildTableGridXml(opened.deck.slides[0]!, {
    offset: { x: toEmu(table.x), y: toEmu(table.y), cx: toEmu(table.w), cy: toEmu(table.h) },
    colWidthsEmu: table.colWidths.map(toEmu),
    rowHeightsEmu: table.rowHeights.map(toEmu),
    cells: table.rows.map((row) =>
      row.map((cell) => ({
        paragraphs: toParagraphs(cell.paragraphs),
        anchor: ANCHOR[cell.valign],
        marginsEmu: { l: padX, r: padX, t: padY, b: padY },
      })),
    ),
  })
    .replace('<a:tblPr/>', table.headerRow ? '<a:tblPr firstRow="1"/>' : '<a:tblPr/>')
    // The engine's grid writer has one border for the whole table and drops fill alpha,
    // so the line under a row and the cell fill go in here, in schema order (ln*, fill).
    .replace(/<a:tcPr([^>]*)\/>/g, (_whole, attrs: string) => {
      const row = Math.floor(index / cols)
      const cell = table.rows[row]![index % cols]!
      index += 1
      const { rule } = table
      const line = (side: 'lnT' | 'lnB') =>
        `<a:${side} w="${Math.round(rule!.widthPt * emuPerPt)}" cap="flat">${solidFill(rule!.color)}</a:${side}>`
      // A shared edge is written on both cells: the fill of the lower one would cover half of it.
      const top = rule?.where === 'all' && row > 0 ? line('lnT') : ''
      const bottom = rule && (rule.where === 'all' || row === last) ? line('lnB') : ''
      return `<a:tcPr${attrs}>${top}${bottom}${cell.fill ? solidFill(cell.fill) : ''}</a:tcPr>`
    })
  const added = appendRawElements(opened, 0, [xml])
  if (!added) throw new Error('the table could not be added to the slide')
  return added.slide
}
