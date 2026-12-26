/**
 * 「자유」에서 AI가 그린 쪽을 본다. 코드로 고칠 수 있는 것(글꼴, 글자 크기, 읽히지 않는 글자색, 표의 색)은 고치고,
 * 고칠 수 없는 것만 까닭으로 돌려준다. 쪽 사양의 모양은 이음오피스의 것이다(frontend/deck/ieum의 slides/page-spec.ts).
 * 글자 너비는 어림이다. 정확히 재는 것은 화면이 하고, 거기서 걸린 쪽은 짜임으로 만든다.
 */
import { contrast, hexColor, MIN_CONTRAST } from "./look.js";
import { pageTexts } from "./contract.js";

export const PAGE = Object.freeze({ width: 1280, height: 720 });
const FONT = "맑은 고딕";
const MIN_PT = 18;
const MAX_ELEMENTS = 40;
const PX_PER_PT = 4 / 3;
/** 맑은 고딕의 줄 높이(글자 크기에 대한 비) */
const LINE = 1.33;
const LINE_SHAPES = new Set(["line", "lineArrow"]);
/** 글 상자를 이만큼 넘게 가려야 바탕으로 본다. */
const TOUCH = 0.03;
/** 색 띠와 그 위의 글 사이(px) */
const INSET = 16;
const MIN_INSET_WIDTH = 120;

const number = (value) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Number(value) : null);
const list = (value) => (Array.isArray(value) ? value : []);
const squeeze = (value) => String(value).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");

const boxOf = (raw) => {
  const [x, y, w, h] = [raw?.x, raw?.y, raw?.w, raw?.h].map(number);
  return [x, y, w, h].includes(null) || w < 1 || h < 1 ? null : { x, y, w, h };
};
/** 화면 안으로 자른다. 밖에만 있으면 null */
const clip = ({ x, y, w, h }) => {
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const width = Math.min(PAGE.width, x + w) - left;
  const height = Math.min(PAGE.height, y + h) - top;
  return width < 1 || height < 1 ? null : { x: left, y: top, w: width, h: height };
};
const shared = (a, b) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const readParagraphs = (raw) =>
  list(raw).flatMap((paragraph) => {
    const runs = list(paragraph?.runs)
      .filter((run) => typeof run?.text === "string" && run.text)
      .map((run) => ({
        text: run.text,
        font: FONT,
        sizePt: Math.max(MIN_PT, number(run.sizePt) || 24),
        color: hexColor(String(run.color || "").slice(0, 7)),
        ...(run.bold === true && { bold: true }),
      }));
    if (!runs.some((run) => run.text.trim())) return [];
    return [{
      runs,
      align: ["center", "right"].includes(paragraph.align) ? paragraph.align : "left",
      lineSpacingPct: Math.min(160, Math.max(95, number(paragraph.lineSpacingPct) || 115)),
      spaceAfterPt: Math.min(40, Math.max(0, number(paragraph.spaceAfterPt) || 0)),
      ...(paragraph.bullet === true && { bullet: true }),
    }];
  });

/** 칠할 색: #rrggbb 또는 곧은 그러데이션. 엔진이 모르는 꼴이면 거기 적힌 첫 색 */
const readFill = (raw) => {
  const plain = hexColor(typeof raw === "string" ? raw.slice(0, 7) : null);
  if (plain || !raw || typeof raw !== "object") return plain;
  const stops = list(raw.stops)
    .map((stop) => ({ offset: Math.min(1, Math.max(0, number(stop?.offset) ?? 0)), color: hexColor(String(stop?.color || "").slice(0, 7)) }))
    .filter(({ color }) => color)
    .sort((a, b) => a.offset - b.offset);
  return stops.length > 1 ? { kind: "linear", angleDeg: Math.min(360, Math.max(-360, number(raw.angleDeg) || 0)), stops } : colorsOf(raw)[0] || null;
};

const readElement = (raw, page, look) => {
  const box = boxOf(raw);
  if (!box) return null;
  const inside = clip(box);
  if (!inside) return null;
  const paragraphs = readParagraphs(raw.paragraphs);
  const valign = ["middle", "bottom"].includes(raw.valign) ? raw.valign : "top";
  if (raw.type === "text") return paragraphs.length ? { type: "text", ...inside, valign, paragraphs } : null;
  if (raw.type === "image") return page.picture ? { type: "image", ...inside, url: page.picture } : null;
  if (raw.type === "table") {
    return page.rows
      ? {
          type: "table", ...inside, rows: page.rows, font: FONT, sizePt: page.rows.length > 5 ? MIN_PT : 22, color: look.ink, padX: 18,
          header: { fill: look.deep, color: look.on, bold: true }, bandFill: look.soft,
          colWidths: page.rows[0].map(() => inside.w / page.rows[0].length), rowHeights: page.rows.map(() => inside.h / page.rows.length),
        }
      : null;
  }
  if (raw.type !== "shape") return null;
  // 글이 없는 도형은 화면 밖으로 이어져도 잘려 보일 뿐이다.
  const fill = readFill(raw.fill);
  const strokeColor = readFill(raw.stroke?.color);
  const rotationDeg = paragraphs.length ? 0 : Math.min(360, Math.max(-360, number(raw.rotationDeg) || 0));
  return {
    type: "shape", shape: String(raw.shape || "rect"), ...(paragraphs.length ? { ...inside, valign, paragraphs } : box),
    ...(fill && { fill }),
    ...(strokeColor && { stroke: { color: strokeColor, widthPt: number(raw.stroke.widthPt) || 1 } }),
    ...(rotationDeg && { rotationDeg }),
    ...(raw.flipH === true && { flipH: true }), ...(raw.flipV === true && { flipV: true }),
  };
};

const charWidth = (char) => (/[ᄀ-ᇿ⺀-鿿가-힯＀-￯]/.test(char) ? 0.95 : char === " " ? 0.32 : /[A-Z0-9%@&]/.test(char) ? 0.62 : 0.53);

/** 글이 차지하는 높이(px) */
const heightOf = (paragraphs, width, scale) =>
  paragraphs.reduce((total, { runs, lineSpacingPct, spaceAfterPt, bullet }) => {
    const size = Math.max(...runs.map(({ sizePt }) => Math.max(MIN_PT, sizePt * scale)));
    const wide = runs.reduce((sum, run) => {
      const em = Math.max(MIN_PT, run.sizePt * scale) * PX_PER_PT * (run.bold ? 1.05 : 1);
      return sum + [...run.text].reduce((part, char) => part + charWidth(char) * em, 0);
    }, 0);
    const lines = Math.max(1, Math.ceil((wide * 1.06) / Math.max(1, width - (bullet ? 24 : 0))));
    return total + (lines * size * LINE * (lineSpacingPct / 100) + spaceAfterPt) * PX_PER_PT;
  }, 0);

/** 칸에 들어갈 때까지 글자를 줄인다. 가장 작은 글자로도 넘치면 false */
const shrink = (element) => {
  const inset = element.type === "shape" ? 20 : 0;
  for (let scale = 1; scale > 0.3; scale -= 0.06) {
    if (heightOf(element.paragraphs, element.w - inset, scale) <= element.h - inset / 2) {
      if (scale < 1) {
        element.paragraphs.forEach(({ runs }) => runs.forEach((run) => { run.sizePt = Math.max(MIN_PT, Math.round(run.sizePt * scale)); }));
      }
      return true;
    }
  }
  return false;
};

/** 색 띠 위의 글이 띠의 끝에 붙어 있으면 안쪽으로 들인다. */
const inset = (element, below) => {
  if (element.type !== "text" || element.paragraphs.some(({ align }) => align !== "left")) return;
  const band = [...below].reverse().find((under) => isSolid(under) && shared(element, under) > 0.97 * element.w * element.h);
  if (!band || band.w >= PAGE.width * 0.9 || element.w < MIN_INSET_WIDTH || element.x - band.x >= INSET) return;
  const right = Math.min(element.x + element.w, band.x + band.w - INSET);
  element.x = band.x + INSET;
  element.w = right - element.x;
};

/** 채움에 쓰인 색을 모두(그러데이션이면 여럿) */
const colorsOf = (fill) => [...JSON.stringify(fill ?? "").matchAll(/#([0-9a-fA-F]{6})/g)].map((found) => hexColor(found[1]));
const isSolid = ({ type, shape, fill }) => type === "shape" && !!fill && !LINE_SHAPES.has(shape);

/** 글 아래에 깔린 색들. 그림이 비치면 null */
const backdropOf = (element, below, background) => {
  const colors = isSolid(element) ? colorsOf(element.fill) : [];
  if (colors.length) return colors;
  for (const under of [...below].reverse()) {
    const covered = shared(element, under) / (element.w * element.h);
    if (covered < TOUCH) continue;
    if (under.type === "image") return null;
    if (!isSolid(under)) continue;
    colors.push(...colorsOf(under.fill));
    if (covered > 0.97) return colors;
  }
  return [...colors, ...background];
};

const readable = (color, backdrop) => !!color && backdrop.every((under) => contrast(color, under) >= MIN_CONTRAST);
const name = (element) => `「${element.paragraphs.map(({ runs }) => runs.map(({ text }) => text).join("")).join(" ").slice(0, 24)}」`;

/** 읽히지 않는 글자색을 이 발표의 색 가운데 읽히는 것으로. 그런 색이 없으면 까닭 */
const recolor = (element, below, background, look) => {
  const backdrop = backdropOf(element, below, background);
  if (!backdrop) return `${name(element)} 글이 그림 위에 있어 읽기 어렵습니다. 글 아래에 색을 채운 도형을 깔거나 그림 밖에 두세요.`;
  const safe = [look.ink, look.on, look.deep, look.bg].find((color) => readable(color, backdrop));
  for (const run of element.paragraphs.flatMap(({ runs }) => runs)) {
    if (readable(run.color, backdrop)) continue;
    if (!safe) return `${name(element)} 글이 서로 다른 바탕에 걸쳐 읽기 어렵습니다. 한 가지 바탕 위에 두세요.`;
    run.color = safe;
  }
  return null;
};

/** 쪽의 글과 견줘 빠지거나 지어낸 글 */
const compareText = (page, elements) => {
  const wanted = pageTexts(page);
  const drawn = elements.flatMap((element) =>
    element.type === "table" ? element.rows.flat() : list(element.paragraphs).map(({ runs }) => runs.map(({ text }) => text).join("")));
  const all = squeeze(drawn.join(""));
  const source = squeeze(wanted.join(""));
  const missing = wanted.filter((value) => !all.includes(squeeze(value)));
  const added = drawn.filter((value) => squeeze(value).length > 3 && !source.includes(squeeze(value)));
  return [
    ...(missing.length ? [`빠진 글: ${missing.slice(0, 4).map((value) => `「${value.slice(0, 40)}」`).join(", ")}`] : []),
    ...(added.length ? [`쪽의 글에 없는 글을 넣었습니다: ${added.slice(0, 3).map((value) => `「${value.slice(0, 40)}」`).join(", ")}`] : []),
  ];
};

const overlaps = (elements) => {
  const texts = elements.flatMap((element, at) => (element.paragraphs || element.type === "table" ? [{ element, at }] : []));
  const label = (element) => (element.type === "table" ? "표" : name(element));
  const found = [];
  texts.forEach(({ element, at }, order) => {
    const area = element.w * element.h;
    for (const { element: other } of texts.slice(order + 1)) {
      if (shared(element, other) > 0.08 * Math.min(area, other.w * other.h)) found.push(`${label(element)}와 ${label(other)}의 글 자리가 겹칩니다.`);
    }
    if (elements.slice(at + 1).some((later) => !later.paragraphs && (later.type === "image" || isSolid(later)) && shared(element, later) > 0.05 * area)) {
      found.push(`${label(element)}이(가) 뒤에 놓은 도형이나 그림에 가려집니다. elements에서 글을 더 뒤에 두세요.`);
    }
  });
  return found;
};

/**
 * @param {unknown} raw AI가 준 쪽 사양
 * @returns {{ spec: object | null, problems: string[] }} problems가 비어 있으면 spec을 쓸 수 있다.
 */
export const checkDesign = (raw, page, look) => {
  const elements = list(raw?.elements).slice(0, MAX_ELEMENTS).map((element) => readElement(element, page, look)).filter(Boolean);
  if (!elements.length) return { spec: null, problems: ["elements가 비어 있거나 읽을 수 없습니다."] };
  const base = readFill(raw.background) || look.bg;
  const background = colorsOf(base);
  const problems = [
    ...elements.flatMap((element, at) => {
      if (!element.paragraphs) return [];
      inset(element, elements.slice(0, at));
      const fits = shrink(element);
      const color = recolor(element, elements.slice(0, at), background, look);
      return [...(fits ? [] : [`${name(element)} 글이 칸(${Math.round(element.w)}×${Math.round(element.h)})보다 깁니다. 칸을 키우세요.`]), ...(color ? [color] : [])];
    }),
    ...overlaps(elements),
    ...compareText(page, elements),
    ...(page.picture && !elements.some(({ type }) => type === "image") ? ["그림을 놓지 않았습니다. type이 image인 요소를 하나 두세요."] : []),
    ...(page.rows && !elements.some(({ type }) => type === "table") ? ["표를 놓지 않았습니다. type이 table인 요소를 하나 두세요."] : []),
  ];
  return { spec: { background: base, elements }, problems: [...new Set(problems)].slice(0, 6) };
};
