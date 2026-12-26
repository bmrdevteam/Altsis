export interface SpecGradientStop {
  offset: number
  color: string
}

export interface SpecLinearGradient {
  kind: 'linear'
  angleDeg: number
  stops: SpecGradientStop[]
}

export interface SpecPathGradient {
  kind: 'path'
  path: 'circle' | 'rect' | 'shape'
  focus?: { left: number; top: number; right: number; bottom: number }
  stops: SpecGradientStop[]
}

const PATTERN_PRESETS = ['divot', 'ltHorz', 'narHorz', 'smConfetti', 'weave', 'ltUpDiag'] as const

export interface SpecPattern {
  kind: 'pattern'
  preset: (typeof PATTERN_PRESETS)[number]
  foreground: string
  background: string
}

const DASH_PRESETS = [
  'solid',
  'sysDot',
  'sysDash',
  'dash',
  'dashDot',
  'lgDash',
  'lgDashDot',
  'lgDashDotDot',
] as const

export interface SpecStroke {
  color: string
  widthPt: number
  dash?: (typeof DASH_PRESETS)[number]
  gradient?: SpecLinearGradient
}

const PATH_POINTS = { M: 2, L: 2, C: 6, Q: 4, Z: 0 } as const

export interface SpecGeometry {
  width: number
  height: number
  commands: { op: keyof typeof PATH_POINTS; points: number[] }[]
}

export interface SpecOuterShadow {
  color: string
  blurPx: number
  distancePx: number
  angleDeg: number
}

export interface SpecGlow {
  color: string
  radiusPx: number
}

export interface SpecShapeEffects {
  outerShadow?: SpecOuterShadow
  glow?: SpecGlow
}

export type SpecBackground = string | SpecLinearGradient | SpecPathGradient
export type SpecFill = SpecBackground | SpecPattern

export function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
}

/** #RGB / #RRGGBB / #RRGGBBAA → normalized #RRGGBB(AA). */
export function normColor(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  let hex = v.trim().replace(/^#/, '').toUpperCase()
  if (/^[0-9A-F]{3}$/.test(hex)) hex = [...hex].map((c) => c + c).join('')
  return /^[0-9A-F]{6}([0-9A-F]{2})?$/.test(hex) ? `#${hex}` : undefined
}

function bounded(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
}

export function parseAngle(v: unknown): number | undefined {
  return bounded(v, -360, 360) ? v : undefined
}

function stops(v: unknown): SpecGradientStop[] | undefined {
  if (!Array.isArray(v) || v.length < 2 || v.length > 32) return undefined
  const result: SpecGradientStop[] = []
  for (const entry of v) {
    const { offset, color } = asRecord(entry)
    const normalized = normColor(color)
    if (!normalized || !bounded(offset, result.at(-1)?.offset ?? 0, 1)) return undefined
    result.push({ offset, color: normalized })
  }
  return result
}

export function parseLinearGradient(v: unknown): SpecLinearGradient | undefined {
  const { kind, angleDeg, stops: raw } = asRecord(v)
  if (kind !== 'linear' || !bounded(angleDeg, -360, 360)) return undefined
  const parsed = stops(raw)
  return parsed ? { kind, angleDeg, stops: parsed } : undefined
}

export function parsePathGradient(v: unknown): SpecPathGradient | undefined {
  const { kind, path, focus, stops: raw } = asRecord(v)
  if (kind !== 'path' || (path !== 'circle' && path !== 'rect' && path !== 'shape'))
    return undefined
  const parsed = stops(raw)
  if (!parsed) return undefined
  if (focus === undefined) return { kind, path, stops: parsed }
  const { left, top, right, bottom } = asRecord(focus)
  if (
    !bounded(left, 0, 1) ||
    !bounded(top, 0, 1) ||
    !bounded(right, 0, 1) ||
    !bounded(bottom, 0, 1)
  ) {
    return undefined
  }
  return { kind, path, focus: { left, top, right, bottom }, stops: parsed }
}

export function parsePattern(v: unknown): SpecPattern | undefined {
  const { kind, preset, foreground, background } = asRecord(v)
  const match = PATTERN_PRESETS.find((value) => value === preset)
  const fg = normColor(foreground)
  const bg = normColor(background)
  return kind === 'pattern' && match && fg && bg
    ? { kind, preset: match, foreground: fg, background: bg }
    : undefined
}

export function parseDash(v: unknown): SpecStroke['dash'] {
  return DASH_PRESETS.find((value) => value === v)
}

export function parseGeometry(v: unknown): SpecGeometry | undefined {
  const { width, height, commands } = asRecord(v)
  if (typeof width !== 'number' || width <= 0 || !Number.isFinite(width)) return undefined
  if (typeof height !== 'number' || height <= 0 || !Number.isFinite(height)) return undefined
  if (!Array.isArray(commands) || commands.length < 1 || commands.length > 128) return undefined
  const result: SpecGeometry['commands'] = []
  for (const command of commands) {
    const { op, points } = asRecord(command)
    if (op !== 'M' && op !== 'L' && op !== 'C' && op !== 'Q' && op !== 'Z') return undefined
    if (result.length === 0 && op !== 'M') return undefined
    if (!Array.isArray(points) || points.length !== PATH_POINTS[op]) return undefined
    if (!points.every((point, i) => bounded(point, 0, i % 2 === 0 ? width : height)))
      return undefined
    result.push({ op, points })
  }
  return { width, height, commands: result }
}

export function parseOuterShadow(v: unknown): SpecOuterShadow | undefined {
  const { color, blurPx, distancePx, angleDeg } = asRecord(v)
  const normalized = normColor(color)
  return normalized &&
    bounded(blurPx, 0, 128) &&
    bounded(distancePx, 0, 128) &&
    bounded(angleDeg, -360, 360)
    ? { color: normalized, blurPx, distancePx, angleDeg }
    : undefined
}

export function parseGlow(v: unknown): SpecGlow | undefined {
  const { color, radiusPx } = asRecord(v)
  const normalized = normColor(color)
  return normalized && bounded(radiusPx, 0, 128) ? { color: normalized, radiusPx } : undefined
}
