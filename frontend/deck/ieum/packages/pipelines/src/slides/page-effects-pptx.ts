import {
  generateParagraphXml,
  patchElementFill,
  patchElementStroke,
  setElementEffects,
  setShapeCustomGeometry,
  type GradientFillPatch,
  type Slide,
  type TextElement,
  type TextRun,
} from '@genoffice/pptx-engine'
import type { SpecShape } from './page-spec'
import {
  parsePattern,
  type SpecLinearGradient,
  type SpecPathGradient,
  type SpecPattern,
} from './page-effects'

const OOXML_TURN = 360 * 60000

function ooxmlAngle(degrees: number): number {
  return ((Math.round(degrees * 60000) % OOXML_TURN) + OOXML_TURN) % OOXML_TURN
}

export function gradientPatch(value: SpecLinearGradient | SpecPathGradient): GradientFillPatch {
  const stops = value.stops.map(({ offset, color }) => ({ pos: offset, color }))
  if (value.kind === 'linear') return { stops, angle: ooxmlAngle(value.angleDeg) }
  const { focus } = value
  return {
    stops,
    path: value.path,
    ...(focus ? { fillTo: { l: focus.left, t: focus.top, r: focus.right, b: focus.bottom } } : {}),
  }
}

const FILL_START = '<p:spPr>'
const FILL_END = '</p:spPr>'

/** The paragraph writer preserves raw runs but does not synthesize a run's gradient. */
export function gradientTextRun(run: TextRun, fill: SpecLinearGradient): TextRun {
  const fillXml = patchElementFill(FILL_START + FILL_END, gradientPatch(fill)).slice(
    FILL_START.length,
    -FILL_END.length,
  )
  const paragraph = generateParagraphXml({ runs: [{ ...run, color: undefined }] })
  const rawXml = (paragraph.match(/<a:r>[\s\S]*?<\/a:r>|<a:br\/>/g) ?? [])
    .join('')
    .replace(/<a:rPr(\s[^>]*?)?(\/?)>/g, (_match, attrs = '', selfClosing) => {
      return `<a:rPr${attrs}>${fillXml}${selfClosing ? '</a:rPr>' : ''}`
    })
  return { ...run, rawXml }
}

function patternXml(value: SpecPattern): string {
  // This path also serves trusted authors that call the builder without first parsing JSON.
  const pattern = parsePattern(value)
  if (!pattern) throw new Error('Invalid slide pattern')
  const color = (hex: string): string => {
    const rgb = hex.slice(1, 7)
    if (hex.length === 7) return `<a:srgbClr val="${rgb}"/>`
    const alpha = Math.round((parseInt(hex.slice(7), 16) / 255) * 100000)
    return `<a:srgbClr val="${rgb}"><a:alpha val="${alpha}"/></a:srgbClr>`
  }
  return (
    `<a:pattFill prst="${pattern.preset}"><a:fgClr>${color(pattern.foreground)}</a:fgClr>` +
    `<a:bgClr>${color(pattern.background)}</a:bgClr></a:pattFill>`
  )
}

export function applyShapeEffects(
  slide: Slide,
  element: TextElement,
  spec: SpecShape,
  toEmu: (px: number) => number,
  emuPerPt: number,
): void {
  if (spec.geometry) {
    const { width, height, commands } = spec.geometry
    const { cx, cy } = element.transform.offset
    setShapeCustomGeometry(slide, element.id, {
      w: cx,
      h: cy,
      cmds: commands.map(({ op, points }) => ({
        op,
        pts: points.map((point, index) =>
          index % 2 === 0 ? (point / width) * cx : (point / height) * cy,
        ),
      })),
    })
  }
  if (spec.fill && typeof spec.fill !== 'string') {
    if (spec.fill.kind === 'pattern') {
      const { foreground: fg, background: bg, preset } = spec.fill
      element.anchor.originalXml = patchElementFill(element.anchor.originalXml, {
        rawFillXml: patternXml(spec.fill),
      })
      element.fill = { type: 'pattern', fg, bg, preset }
    } else {
      const patch = gradientPatch(spec.fill)
      element.anchor.originalXml = patchElementFill(element.anchor.originalXml, patch)
      element.fill = { type: 'gradient', ...patch }
    }
  }
  if (spec.stroke?.dash || spec.stroke?.gradient) {
    const { color, widthPt, dash, gradient } = spec.stroke
    const strokeGradient = gradient
      ? {
          angle: ooxmlAngle(gradient.angleDeg),
          stops: gradient.stops.map(({ offset, color }) => ({ pos: offset, color })),
        }
      : undefined
    element.anchor.originalXml = patchElementStroke(element.anchor.originalXml, {
      color,
      widthEmu: Math.round(widthPt * emuPerPt),
      ...(dash ? { dash } : {}),
      ...(strokeGradient ? { gradient: strokeGradient } : {}),
    })
    if (element.stroke && strokeGradient) {
      element.stroke.fill = { type: 'gradient', ...strokeGradient }
    }
  }
  if (spec.rotationDeg !== undefined) {
    element.transform.rot = ooxmlAngle(spec.rotationDeg)
    element.dirtyTransform = true
  }
  const shadow = spec.effects?.outerShadow
  const glow = spec.effects?.glow
  if (shadow || glow) {
    // This last setter flushes existing dirty flags into the anchor before writing.
    setElementEffects(slide, element.id, {
      ...(shadow
        ? {
            shadow: {
              color: shadow.color,
              blurRad: toEmu(shadow.blurPx),
              dist: toEmu(shadow.distancePx),
              dirDeg: shadow.angleDeg,
            },
          }
        : {}),
      ...(glow ? { glow: { color: glow.color, radius: toEmu(glow.radiusPx) } } : {}),
    })
  }
}
