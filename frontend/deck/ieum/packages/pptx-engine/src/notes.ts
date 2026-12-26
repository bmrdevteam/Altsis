/**
 * Speaker notes (notesSlide) read/write — archive surgery, same approach as
 * duplicateSlide.
 *
 * - Read: slide rels → notesSlide part → body placeholder <a:t> text (\n-separated).
 * - Write: patch the existing notesSlide's body txBody; if there is no notesSlide,
 *   create one (creating a notesMaster too if needed and registering it in
 *   presentation.xml).
 * All changes land in archive.entries: savePptx persists automatically, and the
 * main process's snapshot-style undo (shallow copy of entries) covers them.
 */
import type { OpenedPptx } from './index'
import { relsPathFor, resolveTarget, type PackageArchive } from './zip'
import {
  decodeNumericCharRefs,
  escapeXmlText,
  hasContentTypeOverride,
  maxRelationshipIdNumber,
} from './xml-utils'

const XMLDECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main'

const REL_BASE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const NOTES_SLIDE_REL = `${REL_BASE}/notesSlide`
const NOTES_MASTER_REL = `${REL_BASE}/notesMaster`
const SLIDE_REL = `${REL_BASE}/slide`
const THEME_REL = `${REL_BASE}/theme`

const NOTES_SLIDE_CT = 'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml'
const NOTES_MASTER_CT =
  'application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml'

function setEntry(archive: PackageArchive, path: string, xml: string): void {
  archive.entries.set(path, Buffer.from(xml, 'utf8'))
}

/** Unescape XML text (for reading <a:t>). */
export function unescapeXml(s: string): string {
  return decodeNumericCharRefs(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Path of the slide's notesSlide part (null if there is no notes slide). */
export function notesPathForSlide(archive: PackageArchive, slidePath: string): string | null {
  for (const rel of archive.readRels(slidePath).values()) {
    if (rel.type === NOTES_SLIDE_REL) return resolveTarget(slidePath, rel.target)
  }
  return null
}

/** Find the body placeholder sp block in the notesSlide xml. */
function findBodySp(xml: string): { xml: string; start: number; end: number } | null {
  for (const m of xml.matchAll(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g)) {
    // quote-agnostic: a deck written with type='body' is still a body placeholder
    if (/<p:ph\b[^>]*\btype=["']body["']/.test(m[0])) {
      return { xml: m[0], start: m.index!, end: m.index! + m[0].length }
    }
  }
  return null
}

interface ParsedParagraph {
  readonly raw: string
  readonly start: number
  readonly end: number
  readonly text: string
}

const PARA_RE = /<a:p(?:\s[^>]*)?\/>|<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g
const RUN_RE = /<a:r(?:\s[^>]*)?>([\s\S]*?)<\/a:r>/g
const RPR_RE = /<a:rPr(?:\s[^>]*)?\/>|<a:rPr(?:\s[^>]*)?>[\s\S]*?<\/a:rPr>/
const PARA_CHILD_RE =
  /<a:r(?:\s[^>]*)?>([\s\S]*?)<\/a:r>|<a:br(?:\s[^>]*)?\/>|<a:br(?:\s[^>]*)?>([\s\S]*?)<\/a:br>|<a:fld(?:\s[^>]*)?\/>|<a:fld(?:\s[^>]*)?>([\s\S]*?)<\/a:fld>/g
const TXBODY_RE = /(<p:txBody(?:\s[^>]*)?>)([\s\S]*?)(<\/p:txBody>)/
const SELF_CLOSING_TXBODY_RE = /<p:txBody(?:\s[^>]*)?\/>/
const SPPR_RE = /<p:spPr(?:\s[^>]*)?\/>|<p:spPr(?:\s[^>]*)?>[\s\S]*?<\/p:spPr>/
const STYLE_AFTER_RE = /^(\s*(?:<p:style(?:\s[^>]*)?\/>|<p:style(?:\s[^>]*)?>[\s\S]*?<\/p:style>))/
const BODYPR_RE = /<a:bodyPr(?:\s[^>]*)?\/>|<a:bodyPr(?:\s[^>]*)?>[\s\S]*?<\/a:bodyPr>/
const LANG_RE = /\blang=["']([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)["']/

const TEXT_OR_BR_RE =
  /<a:br(?:\s[^>]*)?\/>|<a:br(?:\s[^>]*)?>[\s\S]*?<\/a:br>|<a:t(?:\s[^>]*)?\/>|<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g

/** Paragraph text in document order; a line break (<a:br>) reads as \n. */
function extractParagraphText(paraInner: string | undefined): string {
  if (!paraInner) return ''
  let out = ''
  for (const t of paraInner.matchAll(TEXT_OR_BR_RE)) {
    if (t[0].startsWith('<a:br')) out += '\n'
    else if (t[1] !== undefined) out += unescapeXml(t[1])
  }
  return out
}

function extractParagraphs(txInner: string): ParsedParagraph[] {
  const paras: ParsedParagraph[] = []
  for (const m of txInner.matchAll(PARA_RE)) {
    paras.push({
      raw: m[0],
      start: m.index!,
      end: m.index! + m[0].length,
      text: extractParagraphText(m[1]),
    })
  }
  return paras
}

function normalizeNotesForRead(text: string): string {
  const lines = text.split(/\r\n|\r|\n/)
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines.join('\n')
}

/** Read notes as plain text (body placeholder paragraphs joined by \n); '' if none. */
export function getSlideNotes(archive: PackageArchive, slidePath: string): string {
  const notesPath = notesPathForSlide(archive, slidePath)
  if (!notesPath) return ''
  const xml = archive.readText(notesPath)
  if (!xml) return ''
  const body = findBodySp(xml)
  if (!body) return ''
  const tx = TXBODY_RE.exec(body.xml)?.[2]
  if (tx === undefined) return ''
  const paras = extractParagraphs(tx).map((p) => p.text)
  // Drop trailing empty paragraphs (PowerPoint templates often carry an empty placeholder paragraph)
  while (paras.length && paras[paras.length - 1] === '') paras.pop()
  return paras.join('\n')
}

function formatTextTag(text: string): string {
  // DrawingML a:t is xsd:string with no attributes; whitespace is preserved as written.
  return `<a:t>${escapeXmlText(text)}</a:t>`
}

/** Runs for text that may hold \n: each \n becomes an <a:br> with the same run properties. */
function textRuns(text: string, rPr: string): string {
  return text
    .split('\n')
    .map((segment) => (segment === '' ? '' : `<a:r>${rPr}${formatTextTag(segment)}</a:r>`))
    .join(rPr ? `<a:br>${rPr}</a:br>` : '<a:br/>')
}

function stripHyperlink(rPrXml: string): string {
  const cleaned = rPrXml
    .replace(/<a:hlinkClick(?:\s[^>]*)?\/>|<a:hlinkClick(?:\s[^>]*)?>[\s\S]*?<\/a:hlinkClick>/g, '')
    .replace(
      /<a:hlinkMouseOver(?:\s[^>]*)?\/>|<a:hlinkMouseOver(?:\s[^>]*)?>[\s\S]*?<\/a:hlinkMouseOver>/g,
      '',
    )
  return cleaned.replace(/^<(a:(?:rPr|endParaRPr))([^>]*)><\/\1>$/, '<$1$2/>')
}

function defaultRunProps(lang: string | null): string {
  return lang ? `<a:rPr lang="${lang}" dirty="0"/>` : '<a:rPr dirty="0"/>'
}

function defaultEndParaProps(lang: string | null): string {
  return lang ? `<a:endParaRPr lang="${lang}"/>` : '<a:endParaRPr/>'
}

/** Infer default language from presentation defaultTextStyle, target slide, other slides, or slide masters. */
function inferDeckLang(opened: OpenedPptx, slidePath: string): string | null {
  const { archive } = opened
  const pres = archive.readText('ppt/presentation.xml')
  if (pres) {
    const defStyle = /<p:defaultTextStyle\b[^>]*>[\s\S]*?<\/p:defaultTextStyle>/.exec(pres)?.[0]
    const fromDef = defStyle ? LANG_RE.exec(defStyle)?.[1] : null
    if (fromDef) return fromDef
  }
  const slideXml = archive.readText(slidePath)
  const fromSlide = slideXml ? LANG_RE.exec(slideXml)?.[1] : null
  if (fromSlide) return fromSlide
  for (const path of archive.entries.keys()) {
    if (!/^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(path)) continue
    const xml = archive.readText(path)
    const hit = xml ? LANG_RE.exec(xml)?.[1] : null
    if (hit) return hit
  }
  for (const s of opened.deck.slides) {
    if (s.path === slidePath) continue
    const xml = archive.readText(s.path)
    const hit = xml ? LANG_RE.exec(xml)?.[1] : null
    if (hit) return hit
  }
  for (const path of archive.entries.keys()) {
    if (!/^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path)) continue
    const xml = archive.readText(path)
    const hit = xml ? LANG_RE.exec(xml)?.[1] : null
    if (hit) return hit
  }
  return null
}

/** text (\n-separated) → fresh notes txBody (used only when no body txBody exists yet). */
function buildNotesTxBody(text: string, lang: string | null): string {
  const lines = text.split(/\r\n|\r|\n/)
  const endPr = defaultEndParaProps(lang)
  const runPr = defaultRunProps(lang)
  const paras = lines.every((l) => l === '')
    ? `<a:p>${endPr}</a:p>`
    : lines
        .map((line) =>
          line === ''
            ? `<a:p>${endPr}</a:p>`
            : `<a:p><a:r>${runPr}${formatTextTag(line)}</a:r></a:p>`,
        )
        .join('')
  return `<p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody>`
}

interface ParaTemplate {
  readonly pPr: string
  readonly rPr: string
  readonly endParaRPr: string
}

function splitParagraphParts(paraRaw: string): {
  readonly selfClosing: boolean
  readonly openTag: string
  readonly pPr: string
  readonly middle: string
  readonly endParaRPr: string
} {
  if (paraRaw.endsWith('/>')) {
    const openTag = `${paraRaw.slice(0, -2).trimEnd()}>`
    return { selfClosing: true, openTag, pPr: '', middle: '', endParaRPr: '' }
  }
  const openMatch = /^<a:p(?:\s[^>]*)?>/.exec(paraRaw)!
  const openTag = openMatch[0]
  let rest = paraRaw.slice(openTag.length, paraRaw.length - '</a:p>'.length)

  const pPrMatch = /^\s*(?:<a:pPr(?:\s[^>]*)?\/>|<a:pPr(?:\s[^>]*)?>[\s\S]*?<\/a:pPr>)/.exec(rest)
  const pPr = pPrMatch ? pPrMatch[0] : ''
  if (pPr) rest = rest.slice(pPr.length)

  const endMatch =
    /(?:<a:endParaRPr(?:\s[^>]*)?\/>|<a:endParaRPr(?:\s[^>]*)?>[\s\S]*?<\/a:endParaRPr>)\s*$/.exec(
      rest,
    )
  const endParaRPr = endMatch ? endMatch[0] : ''
  const middle = endMatch ? rest.slice(0, endMatch.index) : rest

  return { selfClosing: false, openTag, pPr, middle, endParaRPr }
}

function extractFirstRPr(middle: string): string | null {
  for (const m of middle.matchAll(RUN_RE)) {
    const rPr = RPR_RE.exec(m[1]!)?.[0]
    if (rPr) return stripHyperlink(rPr)
  }
  for (const m of middle.matchAll(PARA_CHILD_RE)) {
    const inner = m[1] ?? m[3]
    if (!inner) continue
    const rPr = RPR_RE.exec(inner)?.[0]
    if (rPr) return stripHyperlink(rPr)
  }
  return null
}

function extractTemplateFromPara(
  paraRaw: string,
  fallbackLang: string | null,
): ParaTemplate | null {
  const parts = splitParagraphParts(paraRaw)
  const firstRPr = extractFirstRPr(parts.middle)
  const endParaRPr = parts.endParaRPr ? stripHyperlink(parts.endParaRPr.trim()) : ''
  if (!firstRPr && !endParaRPr && !parts.pPr) return null
  const rPr =
    firstRPr ??
    (endParaRPr
      ? endParaRPr.replace(/^<a:endParaRPr\b/, '<a:rPr').replace(/<\/a:endParaRPr>$/, '</a:rPr>')
      : defaultRunProps(fallbackLang))
  return {
    pPr: parts.pPr.trim(),
    rPr,
    endParaRPr: endParaRPr || defaultEndParaProps(fallbackLang),
  }
}

function defaultTemplate(fallbackLang: string | null): ParaTemplate {
  return {
    pPr: '',
    rPr: defaultRunProps(fallbackLang),
    endParaRPr: defaultEndParaProps(fallbackLang),
  }
}

function buildNewParagraph(line: string, template: ParaTemplate): string {
  if (line === '') {
    return `<a:p>${template.pPr}${template.endParaRPr}</a:p>`
  }
  return `<a:p>${template.pPr}${textRuns(line, template.rPr)}${template.endParaRPr}</a:p>`
}

interface ParaToken {
  readonly kind: 'run' | 'br' | 'fld'
  readonly raw: string
  readonly rPr: string
  readonly text: string
  readonly start: number
  readonly end: number
}

function commonPrefixLen(a: string, b: string): number {
  const limit = Math.min(a.length, b.length)
  let i = 0
  while (i < limit && a.charCodeAt(i) === b.charCodeAt(i)) i += 1
  return i
}

function commonSuffixLen(a: string, b: string, prefixLen: number): number {
  const max = Math.min(a.length, b.length) - prefixLen
  let i = 0
  while (i < max && a.charCodeAt(a.length - 1 - i) === b.charCodeAt(b.length - 1 - i)) i += 1
  return i
}

function parseParaTokens(middle: string): ParaToken[] | null {
  if (middle.replace(PARA_CHILD_RE, '').trim() !== '') return null
  const tokens: ParaToken[] = []
  let offset = 0
  for (const m of middle.matchAll(PARA_CHILD_RE)) {
    const raw = m[0]
    if (m[1] !== undefined) {
      const inner = m[1]
      const rPr = RPR_RE.exec(inner)?.[0] ?? ''
      const text = extractParagraphText(inner)
      tokens.push({ kind: 'run', raw, rPr, text, start: offset, end: offset + text.length })
      offset += text.length
    } else if (raw.startsWith('<a:br')) {
      const inner = m[2] ?? ''
      const rPr = inner ? (RPR_RE.exec(inner)?.[0] ?? '') : ''
      tokens.push({ kind: 'br', raw, rPr, text: '\n', start: offset, end: offset + 1 })
      offset += 1
    } else {
      const inner = m[3] ?? ''
      const rPr = inner ? (RPR_RE.exec(inner)?.[0] ?? '') : ''
      const text = extractParagraphText(inner)
      tokens.push({ kind: 'fld', raw, rPr, text, start: offset, end: offset + text.length })
      offset += text.length
    }
  }
  return tokens
}

function pickStyleRPr(tokens: readonly ParaToken[], idx: number, fallbackRPr: string): string {
  if (idx < tokens.length && tokens[idx]!.kind === 'run') {
    return tokens[idx]!.rPr ? stripHyperlink(tokens[idx]!.rPr) : ''
  }
  for (let i = Math.min(idx - 1, tokens.length - 1); i >= 0; i -= 1) {
    if (tokens[i]!.kind === 'run') {
      return tokens[i]!.rPr ? stripHyperlink(tokens[i]!.rPr) : ''
    }
  }
  for (let i = Math.max(idx, 0); i < tokens.length; i += 1) {
    if (tokens[i]!.kind === 'run') {
      return tokens[i]!.rPr ? stripHyperlink(tokens[i]!.rPr) : ''
    }
  }
  for (let i = Math.min(idx - 1, tokens.length - 1); i >= 0; i -= 1) {
    if (tokens[i]!.rPr) return stripHyperlink(tokens[i]!.rPr)
  }
  for (let i = Math.max(idx, 0); i < tokens.length; i += 1) {
    if (tokens[i]!.rPr) return stripHyperlink(tokens[i]!.rPr)
  }
  return fallbackRPr ? stripHyperlink(fallbackRPr) : ''
}

function patchTokenSlice(
  tokens: readonly ParaToken[],
  newText: string,
  fallbackRPr: string,
): string {
  if (tokens.length === 0) {
    if (newText.length === 0) return ''
    const cleanRPr = fallbackRPr ? stripHyperlink(fallbackRPr) : ''
    return textRuns(newText, cleanRPr)
  }

  const oldText = tokens.map((t) => t.text).join('')
  if (oldText === newText) {
    return tokens.map((t) => t.raw).join('')
  }

  const base = tokens[0]!.start
  const cp = commonPrefixLen(oldText, newText)
  const cs = commonSuffixLen(oldText, newText, cp)
  const suffixBoundary = oldText.length - cs

  let prefixTok = 0
  while (prefixTok < tokens.length && tokens[prefixTok]!.end - base <= cp) prefixTok += 1

  let suffixTok = tokens.length
  while (suffixTok > prefixTok && tokens[suffixTok - 1]!.start - base >= suffixBoundary) {
    suffixTok -= 1
  }

  const keptPrefixChars = prefixTok > 0 ? tokens[prefixTok - 1]!.end - base : 0
  const keptSuffixChars =
    suffixTok < tokens.length ? oldText.length - (tokens[suffixTok]!.start - base) : 0
  const midTokens = tokens.slice(prefixTok, suffixTok)
  const midText = newText.slice(keptPrefixChars, newText.length - keptSuffixChars)

  const out: string[] = []
  for (let i = 0; i < prefixTok; i += 1) out.push(tokens[i]!.raw)

  const hasAnchor = midTokens.some((t) => t.kind === 'br' || t.kind === 'fld')
  if (!hasAnchor) {
    if (midText.length > 0) {
      const cleanRPr = pickStyleRPr(tokens, prefixTok, fallbackRPr)
      out.push(textRuns(midText, cleanRPr))
    }
  } else {
    const fldIndices: number[] = []
    for (let i = 0; i < midTokens.length; i += 1) {
      if (midTokens[i]!.kind === 'fld' || midTokens[i]!.kind === 'br') fldIndices.push(i)
    }

    let matchedFlds: Array<{ readonly tokIdx: number; readonly pos: number }> | null = null
    if (fldIndices.length > 0) {
      const matches: Array<{ readonly tokIdx: number; readonly pos: number }> = []
      let cursor = 0
      let ok = true
      for (const tokIdx of fldIndices) {
        const fldText = midTokens[tokIdx]!.text
        if (fldText.length === 0) {
          matches.push({ tokIdx, pos: cursor })
        } else {
          const pos = midText.indexOf(fldText, cursor)
          if (pos < 0) {
            ok = false
            break
          }
          matches.push({ tokIdx, pos })
          cursor = pos + fldText.length
        }
      }
      if (ok) matchedFlds = matches
    }

    if (matchedFlds) {
      let prevTok = 0
      let prevPos = 0
      for (const { tokIdx, pos } of matchedFlds) {
        out.push(
          patchTokenSlice(
            midTokens.slice(prevTok, tokIdx),
            midText.slice(prevPos, pos),
            fallbackRPr,
          ),
        )
        out.push(midTokens[tokIdx]!.raw)
        prevTok = tokIdx + 1
        prevPos = pos + midTokens[tokIdx]!.text.length
      }
      out.push(patchTokenSlice(midTokens.slice(prevTok), midText.slice(prevPos), fallbackRPr))
    } else {
      // Unmatchable span across anchors: rewrite it as runs; its \n become line breaks
      const cleanRPr = pickStyleRPr(tokens, prefixTok, fallbackRPr)
      if (midText.length > 0) out.push(textRuns(midText, cleanRPr))
    }
  }

  for (let i = suffixTok; i < tokens.length; i += 1) out.push(tokens[i]!.raw)
  return out.join('')
}

function patchParagraph(paraRaw: string, newText: string, template: ParaTemplate): string {
  const parts = splitParagraphParts(paraRaw)
  if (parts.selfClosing) {
    if (newText === '') return paraRaw
    return `${parts.openTag}${textRuns(newText, template.rPr)}${template.endParaRPr}</a:p>`
  }
  if (newText === '') {
    return `${parts.openTag}${parts.pPr}${parts.endParaRPr || template.endParaRPr}</a:p>`
  }

  const fallbackRPr = extractFirstRPr(parts.middle) ?? template.rPr
  const tokens = parseParaTokens(parts.middle)
  if (tokens && tokens.length > 0) {
    const patchedMiddle = patchTokenSlice(tokens, newText, fallbackRPr)
    return `${parts.openTag}${parts.pPr}${patchedMiddle}${parts.endParaRPr}</a:p>`
  }

  return `${parts.openTag}${parts.pPr}${textRuns(newText, fallbackRPr)}${parts.endParaRPr}</a:p>`
}

/** Longest common subsequence anchors between oldTexts and newLines (within bounded DP budget). */
function computeLcsAnchors(
  oldTexts: readonly string[],
  newLines: readonly string[],
): Array<readonly [number, number]> {
  const m = oldTexts.length
  const n = newLines.length
  if (m === 0 || n === 0 || m * n > 250_000) return []
  const dp = new Int32Array((m + 1) * (n + 1))
  const stride = n + 1
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i * stride + j] =
        oldTexts[i] === newLines[j]
          ? dp[(i + 1) * stride + (j + 1)]! + 1
          : Math.max(dp[(i + 1) * stride + j]!, dp[i * stride + (j + 1)]!)
    }
  }
  const anchors: Array<readonly [number, number]> = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (oldTexts[i] === newLines[j]) {
      anchors.push([i, j])
      i += 1
      j += 1
    } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + (j + 1)]!) {
      i += 1
    } else {
      j += 1
    }
  }
  return anchors
}

/**
 * Patch an existing <p:txBody> in place so bodyPr, lstStyle, unchanged paragraphs,
 * and formatting on edited or appended paragraphs are preserved.
 */
function patchNotesTxBody(
  existingTxBody: string,
  text: string,
  fallbackLang: string | null,
): string {
  const match = TXBODY_RE.exec(existingTxBody)
  if (!match) return buildNotesTxBody(text, fallbackLang)
  const [, txOpen, txInner, txClose] = match
  const allOldParas = extractParagraphs(txInner!)
  if (allOldParas.length === 0) {
    const fresh = buildNotesTxBody(text, fallbackLang)
    const freshParas = TXBODY_RE.exec(fresh)?.[2]?.replace(/^<a:bodyPr\/><a:lstStyle\/>/, '') ?? ''
    const bodyPrPrefix = BODYPR_RE.test(txInner!) ? '' : '<a:bodyPr/>'
    return `${txOpen}${bodyPrPrefix}${txInner}${freshParas}${txClose}`
  }

  const txPrefix = txInner!.slice(0, allOldParas[0]!.start)
  const bodyPrPrefix = BODYPR_RE.test(txPrefix) ? '' : '<a:bodyPr/>'
  const txSuffix = txInner!.slice(allOldParas[allOldParas.length - 1]!.end)
  const paraSep =
    allOldParas.length >= 2 ? txInner!.slice(allOldParas[0]!.end, allOldParas[1]!.start) : ''

  const firstTemplate =
    allOldParas
      .map((p) => extractTemplateFromPara(p.raw, fallbackLang))
      .find((tpl): tpl is ParaTemplate => tpl !== null) ?? defaultTemplate(fallbackLang)

  const newLines = text.split(/\r\n|\r|\n/)
  if (newLines.every((l) => l === '')) {
    return `${txOpen}${bodyPrPrefix}${txPrefix}<a:p>${firstTemplate.pPr}${firstTemplate.endParaRPr}</a:p>${txSuffix}${txClose}`
  }

  // Lines that spell out a paragraph with line breaks stay one paragraph (one unit)
  const multiLine = [...new Set(allOldParas.map((p) => p.text).filter((t) => t.includes('\n')))]
    .map((t) => ({ text: t, lines: t.split('\n').length }))
    .sort((a, b) => b.lines - a.lines)
  const units: string[] = []
  for (let j = 0; j < newLines.length;) {
    const hit = multiLine.find(
      (m) => j + m.lines <= newLines.length && newLines.slice(j, j + m.lines).join('\n') === m.text,
    )
    units.push(hit ? hit.text : newLines[j]!)
    j += hit ? hit.lines : 1
  }

  // Drop trailing empty placeholder paragraphs only when they exceed the target line count
  const oldParas = [...allOldParas]
  while (oldParas.length > units.length && oldParas[oldParas.length - 1]!.text === '') {
    oldParas.pop()
  }

  const templateAt = (oldIdx: number): ParaTemplate => {
    for (let k = Math.min(oldIdx, oldParas.length - 1); k >= 0; k -= 1) {
      const tpl = extractTemplateFromPara(oldParas[k]!.raw, fallbackLang)
      if (tpl) return tpl
    }
    return firstTemplate
  }

  // Exact prefix and suffix matches stay byte-identical
  let prefix = 0
  while (
    prefix < oldParas.length &&
    prefix < units.length &&
    oldParas[prefix]!.text === units[prefix]
  ) {
    prefix += 1
  }
  let suffix = 0
  while (
    suffix < oldParas.length - prefix &&
    suffix < units.length - prefix &&
    oldParas[oldParas.length - 1 - suffix]!.text === units[units.length - 1 - suffix]
  ) {
    suffix += 1
  }

  const outParas: string[] = []
  for (let i = 0; i < prefix; i += 1) outParas.push(oldParas[i]!.raw)

  const oldMid = oldParas.slice(prefix, oldParas.length - suffix)
  const newMid = units.slice(prefix, units.length - suffix)
  const anchors = computeLcsAnchors(
    oldMid.map((p) => p.text),
    newMid,
  )

  const emitGap = (
    oStart: number,
    oEnd: number,
    nStart: number,
    nEnd: number,
    precedingOldIdx: number,
  ) => {
    const oLen = oEnd - oStart
    const nLen = nEnd - nStart
    // Edited text inside paragraphs with line breaks: when the gap keeps the same number of
    // lines, give each old paragraph as many lines as it had, so its <a:br> stay in place.
    const oldLineCounts = oldMid.slice(oStart, oEnd).map((p) => p.text.split('\n').length)
    const gapLines = newMid.slice(nStart, nEnd).flatMap((u) => u.split('\n'))
    if (
      oldLineCounts.some((c) => c > 1) &&
      oldLineCounts.reduce((a, b) => a + b, 0) === gapLines.length
    ) {
      let cursor = 0
      for (let k = 0; k < oLen; k += 1) {
        const take = oldLineCounts[k]!
        outParas.push(
          patchParagraph(
            oldMid[oStart + k]!.raw,
            gapLines.slice(cursor, cursor + take).join('\n'),
            templateAt(prefix + oStart + k),
          ),
        )
        cursor += take
      }
      return
    }
    for (let k = 0; k < nLen; k += 1) {
      const line = newMid[nStart + k]!
      if (k < oLen) {
        const oldIdx = prefix + oStart + k
        outParas.push(patchParagraph(oldMid[oStart + k]!.raw, line, templateAt(oldIdx)))
      } else {
        const refIdx = oLen > 0 ? prefix + oEnd - 1 : precedingOldIdx
        outParas.push(buildNewParagraph(line, templateAt(refIdx)))
      }
    }
  }

  let prevO = 0
  let prevN = 0
  let lastOldIdx = prefix - 1
  for (const [ao, an] of anchors) {
    emitGap(prevO, ao, prevN, an, lastOldIdx)
    outParas.push(oldMid[ao]!.raw)
    lastOldIdx = prefix + ao
    prevO = ao + 1
    prevN = an + 1
  }
  emitGap(prevO, oldMid.length, prevN, newMid.length, lastOldIdx)

  for (let i = oldParas.length - suffix; i < oldParas.length; i += 1) {
    outParas.push(oldParas[i]!.raw)
  }

  return `${txOpen}${bodyPrPrefix}${txPrefix}${outParas.join(paraSep)}${txSuffix}${txClose}`
}

/** Insert or replace <p:txBody> in a <p:sp> at the CT_Shape schema slot (after spPr/style, before extLst). */
function insertTxBodyInSp(spXml: string, txBody: string): string {
  if (SELF_CLOSING_TXBODY_RE.test(spXml)) {
    return spXml.replace(SELF_CLOSING_TXBODY_RE, () => txBody)
  }
  const spPr = SPPR_RE.exec(spXml)
  if (spPr) {
    let insertAt = spPr.index + spPr[0].length
    const styleAfter = STYLE_AFTER_RE.exec(spXml.slice(insertAt))
    if (styleAfter) insertAt += styleAfter[1]!.length
    return spXml.slice(0, insertAt) + txBody + spXml.slice(insertAt)
  }
  return spXml.replace('</p:sp>', () => `${txBody}</p:sp>`)
}

const NOTES_BODY_SP_OPEN =
  '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder"/>' +
  '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>' +
  '<p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>'

/**
 * Write notes (overwrite): patch the existing notesSlide's body txBody;
 * if there is no notesSlide, create the part (with a notesMaster if needed).
 */
export function setSlideNotes(opened: OpenedPptx, slideIndex: number, text: string): boolean {
  const slide = opened.deck.slides[slideIndex]
  if (!slide) return false
  const { archive } = opened
  const existingPath = notesPathForSlide(archive, slide.path)
  const normalizedTarget = normalizeNotesForRead(text)
  if (!existingPath && normalizedTarget === '') return true
  if (existingPath && getSlideNotes(archive, slide.path) === normalizedTarget) return true

  const fallbackLang = inferDeckLang(opened, slide.path)
  const notesPath = existingPath ?? createNotesSlide(opened, slide.path, fallbackLang)
  if (!notesPath) return false
  const xml = archive.readText(notesPath)
  if (!xml) return false

  const body = findBodySp(xml)
  let next: string
  if (body) {
    const existingTx = TXBODY_RE.exec(body.xml)?.[0]
    const txBody = existingTx
      ? patchNotesTxBody(existingTx, text, fallbackLang)
      : buildNotesTxBody(text, fallbackLang)
    const patched = existingTx
      ? body.xml.replace(TXBODY_RE, () => txBody)
      : insertTxBodyInSp(body.xml, txBody)
    next = xml.slice(0, body.start) + patched + xml.slice(body.end)
  } else {
    const txBody = buildNotesTxBody(text, fallbackLang)
    next = xml.replace('</p:spTree>', () => `${NOTES_BODY_SP_OPEN}${txBody}</p:sp></p:spTree>`)
  }
  setEntry(archive, notesPath, next)
  return true
}

/** Add an Override to [Content_Types].xml (skipped if already present). */
export function addContentTypeOverride(
  archive: PackageArchive,
  partPath: string,
  contentType: string,
): void {
  const ctPath = '[Content_Types].xml'
  const ct = archive.readText(ctPath)
  if (!ct || hasContentTypeOverride(ct, partPath)) return
  setEntry(
    archive,
    ctPath,
    ct.replace(
      '</Types>',
      () => `<Override PartName="/${partPath}" ContentType="${contentType}"/></Types>`,
    ),
  )
}

/** Append a relationship to a part's rels, creating the rels file if missing. Returns the new rId. */
export function appendRelationship(
  archive: PackageArchive,
  partPath: string,
  type: string,
  target: string,
): string {
  const relsPath = relsPathFor(partPath)
  let xml =
    archive.readText(relsPath) ??
    XMLDECL +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
  const maxRid = maxRelationshipIdNumber(xml)
  const rid = `rId${maxRid + 1}`
  xml = xml.replace(
    '</Relationships>',
    `<Relationship Id="${rid}" Type="${type}" Target="${target}"/></Relationships>`,
  )
  setEntry(archive, relsPath, xml)
  return rid
}

const THEME_CT = 'application/vnd.openxmlformats-officedocument.theme+xml'

const NOTES_MASTER_BG = '<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>'

const NOTES_MASTER_STYLE =
  '<p:notesStyle><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">' +
  '<a:defRPr sz="1200" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>' +
  '<a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr>' +
  '</a:lvl1pPr></p:notesStyle>'

function placeholderSp(
  id: number,
  name: string,
  ph: string,
  box: readonly [number, number, number, number],
  options: { locks?: string; algn?: 'l' | 'r'; anchor?: 'b'; image?: boolean } = {},
): string {
  const [x, y, cx, cy] = box
  const geometry =
    `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
  const spPr = options.image
    ? `<p:spPr>${geometry}<a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr>`
    : `<p:spPr>${geometry}</p:spPr>`
  const txBody = options.image
    ? ''
    : '<p:txBody>' +
      `<a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"${options.anchor ? ` anchor="${options.anchor}"` : ''}/>` +
      (options.algn
        ? `<a:lstStyle><a:lvl1pPr algn="${options.algn}"><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle>`
        : '<a:lstStyle/>') +
      '<a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>'
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/>` +
    `<p:cNvSpPr><a:spLocks ${options.locks ?? 'noGrp="1"'}/></p:cNvSpPr>` +
    `<p:nvPr>${ph}</p:nvPr></p:nvSpPr>${spPr}${txBody}</p:sp>`
  )
}

/** The six placeholders PowerPoint puts on a new notes master (portrait notes page). */
function notesMasterPlaceholders(archive: PackageArchive): string {
  const pres = archive.readText('ppt/presentation.xml') ?? ''
  const size = /<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/.exec(pres)
  const slideCx = size ? Number(size[1]) : 12192000
  const slideCy = size ? Number(size[2]) : 6858000
  let imgCy = 3086100
  let imgCx = Math.round((imgCy * slideCx) / slideCy)
  if (imgCx > 5486400) {
    imgCx = 5486400
    imgCy = Math.round((imgCx * slideCy) / slideCx)
  }
  const imgX = Math.round((6858000 - imgCx) / 2)
  return (
    placeholderSp(
      2,
      'Header Placeholder 1',
      '<p:ph type="hdr" sz="quarter"/>',
      [0, 0, 2971800, 458788],
      { algn: 'l' },
    ) +
    placeholderSp(
      3,
      'Date Placeholder 2',
      '<p:ph type="dt" idx="1"/>',
      [3884613, 0, 2971800, 458788],
      { algn: 'r' },
    ) +
    placeholderSp(
      4,
      'Slide Image Placeholder 3',
      '<p:ph type="sldImg" idx="2"/>',
      [imgX, 1143000, imgCx, imgCy],
      {
        locks: 'noGrp="1" noRot="1" noChangeAspect="1"',
        image: true,
      },
    ) +
    placeholderSp(
      5,
      'Notes Placeholder 4',
      '<p:ph type="body" sz="quarter" idx="3"/>',
      [685800, 4400550, 5486400, 3600450],
    ) +
    placeholderSp(
      6,
      'Footer Placeholder 5',
      '<p:ph type="ftr" sz="quarter" idx="4"/>',
      [0, 8685213, 2971800, 458787],
      { algn: 'l', anchor: 'b' },
    ) +
    placeholderSp(
      7,
      'Slide Number Placeholder 6',
      '<p:ph type="sldNum" sz="quarter" idx="5"/>',
      [3884613, 8685213, 2971800, 458787],
      { algn: 'r', anchor: 'b' },
    )
  )
}

/** Copy the slide master's theme to a new theme part for the notes master; returns its path. */
function copyThemeForNotesMaster(archive: PackageArchive): string | null {
  const keys = [...archive.entries.keys()]
  const themes = keys.filter((p) => /^ppt\/theme\/theme\d+\.xml$/.test(p))
  const masterRels = archive.readText('ppt/slideMasters/_rels/slideMaster1.xml.rels') ?? ''
  const masterTheme = /Target="(?:\.\.\/|\/ppt\/)theme\/(theme\d+\.xml)"/.exec(masterRels)?.[1]
  const source =
    masterTheme && themes.includes(`ppt/theme/${masterTheme}`)
      ? `ppt/theme/${masterTheme}`
      : themes[0]
  if (!source) return null
  const bytes = archive.entries.get(source)
  if (!bytes) return null
  let max = 0
  for (const p of themes) max = Math.max(max, Number(/theme(\d+)\.xml$/.exec(p)![1]))
  const target = `ppt/theme/theme${max + 1}.xml`
  archive.entries.set(target, Buffer.from(bytes))
  addContentTypeOverride(archive, target, THEME_CT)
  return target
}

/** Ensure a notesMaster exists and return its part path. Created and registered in the presentation if missing. */
function ensureNotesMaster(archive: PackageArchive): string | null {
  for (const path of archive.entries.keys()) {
    if (/^ppt\/notesMasters\/notesMaster\d+\.xml$/.test(path)) return path
  }
  const path = 'ppt/notesMasters/notesMaster1.xml'
  const xml =
    XMLDECL +
    `<p:notesMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">` +
    `<p:cSld>${NOTES_MASTER_BG}<p:spTree>` +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/>' +
    '<a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    notesMasterPlaceholders(archive) +
    '</p:spTree></p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2"' +
    ' accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    NOTES_MASTER_STYLE +
    '</p:notesMaster>'
  setEntry(archive, path, xml)
  addContentTypeOverride(archive, path, NOTES_MASTER_CT)
  // PowerPoint refuses a deck whose notes master shares the slide master's theme
  // part, so the notes master gets its own copy of that theme.
  const theme = copyThemeForNotesMaster(archive)
  if (theme) appendRelationship(archive, path, THEME_REL, `../${theme.slice(4)}`)
  // Register notesMasterIdLst in presentation.xml
  const presPath = 'ppt/presentation.xml'
  const pres = archive.readText(presPath)
  if (pres) {
    const existingList = /<p:notesMasterIdLst\b[^>]*(?:\/>|>[\s\S]*?<\/p:notesMasterIdLst>)/.exec(
      pres,
    )?.[0]
    if (!existingList || existingList.endsWith('/>')) {
      const rid = appendRelationship(
        archive,
        presPath,
        NOTES_MASTER_REL,
        'notesMasters/notesMaster1.xml',
      )
      const list = `<p:notesMasterIdLst><p:notesMasterId r:id="${rid}"/></p:notesMasterIdLst>`
      const next = existingList
        ? pres.replace(existingList, () => list)
        : pres.includes('</p:sldMasterIdLst>')
          ? pres.replace('</p:sldMasterIdLst>', () => `</p:sldMasterIdLst>${list}`)
          : pres.replace('<p:sldIdLst>', () => `${list}<p:sldIdLst>`)
      setEntry(archive, presPath, next)
    }
  }
  return path
}

/** Create an empty notesSlide for a slide (part + rels + CT + slide rels); returns the part path. */
function createNotesSlide(
  opened: OpenedPptx,
  slidePath: string,
  lang: string | null,
): string | null {
  const { archive } = opened
  if (!ensureNotesMaster(archive)) return null

  let maxNum = 0
  for (const path of archive.entries.keys()) {
    const m = /^ppt\/notesSlides\/notesSlide(\d+)\.xml$/.exec(path)
    if (m) maxNum = Math.max(maxNum, Number(m[1]))
  }
  const notesPath = `ppt/notesSlides/notesSlide${maxNum + 1}.xml`

  const xml =
    XMLDECL +
    `<p:notes xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">` +
    '<p:cSld><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/>' +
    '<a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder"/>' +
    '<p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>' +
    '<p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
    NOTES_BODY_SP_OPEN +
    `<p:txBody><a:bodyPr/><a:lstStyle/><a:p>${defaultEndParaProps(lang)}</a:p></p:txBody></p:sp>` +
    '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>'
  setEntry(archive, notesPath, xml)
  addContentTypeOverride(archive, notesPath, NOTES_SLIDE_CT)

  // notesSlide rels: notesMaster + owning slide
  const master = [...archive.entries.keys()].find((p) =>
    /^ppt\/notesMasters\/notesMaster\d+\.xml$/.test(p),
  )!
  appendRelationship(archive, notesPath, NOTES_MASTER_REL, `../${master.slice(4)}`)
  appendRelationship(archive, notesPath, SLIDE_REL, `../${slidePath.slice(4)}`)

  // slide rels: point to the new notesSlide
  appendRelationship(archive, slidePath, NOTES_SLIDE_REL, `../${notesPath.slice(4)}`)
  return notesPath
}
