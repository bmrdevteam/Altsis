/**
 * 활동지를 짧게 적는 도구. 글 에디터의 표·색·그림·수식만 쓴다 — 선생님이 에디터에서 그대로 고치고, 학생이 칸 안에 답을 적는다(밑줄 빈칸, 누르는 네모).
 * 학교급마다 머리가 다르다: 초등은 큰 그림과 밝은 면, 중등은 색을 채운 표지, 고등은 흰 바탕에 굵은 테두리.
 * 그림은 frontend/public/paper-art에 있다(ws-로 시작).
 */
const styled = (text, css) => (css ? `<span style="${css}">${text}</span>` : text);
/** 글 조각. s 크기, c 색, b 굵게, f 명조(지문) */
export const run = (text, { s, c, b, f } = {}) =>
  styled(b ? `<strong>${text}</strong>` : text, [c && `color: ${c}`, s && `font-size: ${s}px`, f && "font-family: 'Noto Serif KR', serif"].filter(Boolean).join("; "));
export const p = (inside, align, lineHeight) => {
  const css = [align && `text-align: ${align}`, lineHeight && `line-height: ${lineHeight}`].filter(Boolean).join("; ");
  return css ? `<p style="${css}">${inside}</p>` : `<p>${inside}</p>`;
};
/** 답을 적을 빈 줄 */
export const blank = (count = 1) => "<p></p>".repeat(count);
/** 누르면 표시되고, 인쇄하면 네모로 나오는 칸 */
export const tick = '<input type="checkbox" data-inline-checkbox data-checked="false" />';
/** 분수의 빈칸: 위아래에 수를 적는다 */
export const fractionSlot = () => p("______", "center") + p("", "center");
/** 글 속의 밑줄(____)은 밑줄 친 빈칸이 된다: 누르고 쓰면 글자에도 밑줄이 그어진다 */
const withSlots = (html) => html.replace(/_{4,}/g, (line) => `<u>${"\u00a0".repeat(Math.round(line.length * 1.8))}</u>`);
/** 이어진 빈칸은 하나로 줄어든다 */
export const wide = (count) => "\u00a0".repeat(count);
export const pic = (name, width) => `<img src="/paper-art/ws-${name}.svg" alt="" width="${width}" data-align="center">`;

const EDGE = { none: (bg) => (bg ? `border-width: 1px; border-style: solid; border-color: ${bg}` : "border-style: none") };
/** 표의 칸. bg 면의 색, edge [두께, 색, 모양] */
const cell = ({ h = blank(), bg, edge, pad = 8, v = "middle", span = 1, tall = 1 }, widths) => {
  const line = edge ? `border-width: ${edge[0]}px; border-style: ${edge[2] ?? "solid"}; border-color: ${edge[1]}` : EDGE.none(bg);
  return `<td${span > 1 ? ` colspan="${span}"` : ""}${tall > 1 ? ` rowspan="${tall}"` : ""} colwidth="${widths.join(",")}" style="${bg ? `background-color: ${bg}; ` : ""}vertical-align: ${v}; ${line}; padding: ${pad}px">${h}</td>`;
};
/** 표의 너비(px). A4에서 보통 여백을 뺀 너비 */
const SHEET = 656;
/** 줄마다 칸이 놓이는 열. 아래로 이어진 칸(tall)이 차지한 열은 건너뛴다 */
const placed = (rows) => {
  const taken = [];
  return rows.map((row) => {
    let at = 0;
    const starts = row.map(({ span = 1, tall = 1 }) => {
      while (taken[at] > 0) at += 1;
      const start = at;
      for (let k = 0; k < span; k += 1) taken[at + k] = Math.max(taken[at + k] ?? 0, 0) + tall;
      at += span;
      return start;
    });
    for (let k = 0; k < taken.length; k += 1) taken[k] = Math.max((taken[k] ?? 0) - 1, 0);
    return starts;
  });
};
/** 너비(w)를 적지 않은 열은 남는 너비를 똑같이 나눠 갖는다 */
export const grid = (...rows) => {
  const starts = placed(rows);
  const count = Math.max(...rows.map((row, r) => Math.max(...row.map(({ span = 1 }, c) => starts[r][c] + span))));
  const given = Array(count).fill(0);
  rows.forEach((row, r) => row.forEach(({ w, span = 1 }, c) => w && span === 1 && (given[starts[r][c]] = w)));
  const rest = Math.floor((SHEET - given.reduce((sum, w) => sum + w, 0)) / Math.max(given.filter((w) => !w).length, 1));
  const widths = given.map((w) => w || rest);
  // 나누어떨어지지 않은 몇 px은 마지막 열이 갖는다
  if (given.includes(0)) widths[given.lastIndexOf(0)] += SHEET - widths.reduce((sum, w) => sum + w, 0);
  return `<table><tbody>${rows.map((row, r) => `<tr>${row.map((one, c) => cell(one, widths.slice(starts[r][c], starts[r][c] + (one.span ?? 1)))).join("")}</tr>`).join("")}</tbody></table>`;
};
/** 묶음 사이. 종이 한 장을 채우도록 남는 자리를 나눠 갖는다 */
export const gap = "<p></p>";

const NAMES = { ko: `____학년 ____반 ____번${wide(3)}이름 ______________`, en: `Name ____________________${wide(3)}Class ________${wide(3)}Date ________` };

/** 활동지의 색. level은 머리의 모양 */
export const PALETTES = Object.freeze({
  tomato: { deep: "#d94f22", main: "#d94f22", cover: "#fff3cf", soft: "#fff0e4", note: "#fff7d6", line: "#f2b48f", ink: "#4a2413", dim: "#8d5a41", spark: "#ffe08a" },
  sky: { deep: "#1a78ae", main: "#1a78ae", cover: "#d8f0fb", soft: "#e4f4fb", note: "#fff6cf", line: "#9fd0e8", ink: "#123a54", dim: "#4a6d83", spark: "#ffe27a" },
  leaf: { deep: "#3b7f38", main: "#3b7f38", cover: "#e2f4d5", soft: "#edf7e6", note: "#fff8d9", line: "#b2d8a2", ink: "#213f1f", dim: "#54714f", spark: "#ffe27a" },
  grape: { deep: "#7a3e86", main: "#8d4a9b", cover: "#f6e6f9", soft: "#f7ecf8", note: "#fdf0f3", line: "#d9b6df", ink: "#3a2140", dim: "#735a79", spark: "#ffd0dc" },
  berry: { deep: "#c23d6b", main: "#b93663", cover: "#ffe6ee", soft: "#fdecf2", note: "#fff6da", line: "#efb6ca", ink: "#4c1c2f", dim: "#86566a", spark: "#ffe3a8" },
  pine: { deep: "#1f6b4f", main: "#1f6b4f", cover: "#ddf1e6", soft: "#e8f3ec", note: "#fbf3df", line: "#a9cdb9", ink: "#1d3329", dim: "#54705f", spark: "#ffd37a" },
  ocean: { deep: "#1d5b8f", main: "#1f6299", cover: "#dcecf8", soft: "#e7f1f9", note: "#fdf5dd", line: "#a8c9e3", ink: "#17324a", dim: "#4f6a80", spark: "#ffd98c" },
  clay: { deep: "#a34a24", main: "#a34a24", cover: "#fbe7d8", soft: "#fbefe6", note: "#f1f6ee", line: "#e2bba4", ink: "#43220f", dim: "#7d5a48", spark: "#ffe0a3" },
  night: { deep: "#1d2b5f", main: "#2b3f8c", cover: "#e5e9f8", soft: "#eceffa", note: "#fff3ea", line: "#b9c3e6", ink: "#1a2348", dim: "#565f88", spark: "#ffb27d" },
  deep: { deep: "#0f5c63", main: "#14737b", cover: "#ddf0f0", soft: "#e6f3f3", note: "#fdf6e1", line: "#a5cfd1", ink: "#123639", dim: "#4d6d70", spark: "#f6c453" },
  plum: { deep: "#5b2a5e", main: "#6d3470", cover: "#f2e5f3", soft: "#f5ecf5", note: "#eef4f4", line: "#d2b3d4", ink: "#35193a", dim: "#70556f", spark: "#ffcf9e" },
});

/**
 * 한 활동지의 부품. 색(L)과 언어를 쥐고 있어 쓰는 쪽은 내용만 적는다.
 * @param {"elementary"|"middle"|"high"} level
 * @param {keyof typeof PALETTES} palette
 * @param {"ko"|"en"} [locale]
 */
export const sheet = (level, palette, locale = "ko") => {
  const L = PALETTES[palette];
  const names = p(run(NAMES[locale], { s: 13, c: L.ink }), "right");
  const white = { c: "#ffffff", b: 1 };
  const heads = {
    elementary: ({ unit, title, sub, art, size }) =>
      grid(
        [{ h: pic(art, 216), bg: L.cover, pad: 8, w: 244, tall: 2 }, { h: p(run(unit, { s: 14, ...white }), "center"), bg: L.main, pad: 6 }],
        [{ h: p(run(title, { s: size ?? 34, c: L.main, b: 1 }), "left", 1.25) + p(run(sub, { s: 15, c: L.ink })), bg: L.cover, pad: 16 }],
        [{ h: names, bg: L.soft, pad: 7, span: 2 }]
      ),
    middle: ({ unit, title, sub, art, size }) =>
      grid(
        [
          { h: p(run(unit, { s: 14, c: L.spark, b: 1 })) + p(run(title, { s: size ?? 31, ...white }), "left", 1.25) + p(run(sub, { s: 14, c: "#ffffff" })), bg: L.deep, pad: 19 },
          { h: pic(art, 190), bg: L.deep, pad: 5, w: 216 },
        ],
        [{ h: names, bg: L.soft, pad: 7, span: 2 }]
      ),
    high: ({ unit, title, sub, art, size }) =>
      `${grid([
        { h: p(run(unit, { s: 13, c: L.main, b: 1 })) + p(run(title, { s: size ?? 29, c: L.ink, b: 1 }), "left", 1.25) + p(run(sub, { s: 14, c: L.dim })), edge: [3, L.deep], pad: 14 },
        { h: pic(art, 166), bg: L.deep, edge: [3, L.deep], pad: 4, w: 190 },
      ])}\n\n${names}`,
  };
  const box = (h, more = {}) => ({ h, edge: [2, L.line], pad: 8, ...more });
  const say = (text, more = {}) => p(run(text, { s: 15, c: L.ink }), more.align, more.lh);
  const label = (text, more = {}) => ({ h: p(run(text, { s: 14, ...white }), "center"), bg: L.main, pad: 5, ...more });
  return {
    L,
    head: (words) => heads[level](words),
    /** 번호가 붙은 제목 줄 */
    step: (number, title, hint) =>
      grid([
        { h: p(run(number, { s: 18, ...white }), "center"), bg: L.main, pad: 4, w: 46 },
        { h: p(run(title, { s: 17, c: L.ink, b: 1 }) + (hint ? run(wide(2) + hint, { s: 13, c: L.dim }) : "")), bg: L.soft, pad: 6 },
      ]),
    /** 말을 거는 그림과 여는 글 */
    talk: (art, title, text) => grid([{ h: pic(art, 74), pad: 4, w: 96 }, { h: p(run(title, { s: 15, c: L.main, b: 1 })) + say(text), bg: L.note, pad: 11 }]),
    /** 이름표와 그 내용 한 줄(핵심 정리, 낱말 상자) */
    tag: (name, h, more = {}) => grid([label(name, { w: more.w ?? 104 }), { h, bg: L.note, pad: 10 }]),
    /** 지문과 옆의 길잡이 */
    reading: (paragraphs, title, notes) =>
      grid([
        { h: paragraphs.map(([mark, text]) => p((mark ? run(`${mark}${wide(1)}`, { s: 13, c: L.main, b: 1 }) : "") + run(text, { s: 15, c: L.ink, f: 1 }), "left", 1.75)).join(""), edge: [2, L.line], pad: 15, v: "top" },
        { h: p(run(title, { s: 13, c: L.main, b: 1 })) + notes.map((note) => p(run(note, { s: 13, c: L.ink }))).join(""), bg: L.note, pad: 12, w: 178, v: "top" },
      ]),
    /** 머리 줄이 있는 표. 수는 그만큼의 빈 줄, widths의 0은 남는 너비 */
    table: (heads, rows, widths = []) =>
      grid(
        heads.map((text, at) => label(text, { w: widths[at] || undefined })),
        ...rows.map((row) => row.map((one, at) => box(typeof one === "string" && one ? p(run(one, { s: 14, c: L.ink })) : blank(one || 1), { w: widths[at] || undefined })))
      ),
    boxes: (...rows) => grid(...rows.map((row) => row.map((one) => (typeof one === "string" ? box(one, { v: "top" }) : box(one.h, one))))),
    dashes: (...cells) => grid(cells.map((h) => box(h, { edge: [2, L.line, "dashed"], v: "top" }))),
    /** 글을 쓸 줄 */
    lines: (count) => grid(...Array.from({ length: count }, () => [box(blank(), { pad: 5 })])),
    check: (name, ...items) => grid([label(name, { w: 112 }), ...items.map((text) => ({ h: p(`${tick} ${run(text, { s: 14, c: L.ink })}`, "center"), bg: L.soft, pad: 6 }))]),
    say,
    strong: (text) => run(text, { s: 15, c: L.main, b: 1 }),
  };
};

/** 활동지의 글. 비어 있는 것은 뺀다 */
export const pages = (...blocks) => withSlots(blocks.filter(Boolean).join("\n\n"));
