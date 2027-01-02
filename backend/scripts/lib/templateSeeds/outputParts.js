/**
 * 활동의 「출력」(낸 응답을 보이는 문서 한 장)을 짧게 적는 도구. outputs.js·outputsEnglish.js가 쓴다.
 * 자리 표식의 모양은 src/utils/activityOutput.js와 같다. 칸은 이름으로 가리키고, 번호는 만들 때(renderOutput) 채운다.
 */
const HEAD = "background-color: #f1f2f4";
const WIDTHS = [100, 228, 100, 228];
const escaped = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const AUTO = { ko: { school: "학교 이름", submitter: "낸 사람", submitterClass: "학년·반", submittedAt: "낸 날" }, en: { school: "School name", submitter: "Submitted by", submitterClass: "Grade and class", submittedAt: "Date submitted" } };

const CLASS = { ko: "학년·반", en: "grade" };

/** 글 속의 자리: `{칸}` 답 · `{칸[]}` 보기를 모두 적고 고른 것에 표시 · `{칸=한글}` 금액을 한글로 · `{결재.부장}` 메일 머지로 꺼낸 값(src/utils/mergeValue.js) · `{칸|date:YYYY.MM.DD}` 메일 머지의 가공 · `{칸@class}` 고른 학생의 학년과 반 · `{@school}` `{@submitter}` `{@submitterClass}` `{@submittedAt}` */
const fill = (text, { idOf, locale }) =>
  text.split(/(\{[^{}]+\})/).map((piece) => {
    if (!piece.startsWith("{") || !piece.endsWith("}")) return escaped(piece);
    const name = piece.slice(1, -1);
    if (name.startsWith("@")) return `<span data-output="${name.slice(1)}">${AUTO[locale][name.slice(1)]}</span>`;
    if (name.endsWith("@class")) {
      const label = name.slice(0, -6);
      return `<span data-output="class:${idOf(label)}">${escaped(label)} ${CLASS[locale]}</span>`;
    }
    if (name.startsWith("결재.")) return `<span data-output="merge:${idOf("결재")}:${encodeURIComponent(name.slice(3))}">${escaped(name.slice(3))}</span>`;
    if (name.includes("|")) {
      const [label, ...pipes] = name.split("|");
      return `<span data-output="merge:${idOf(label)}:${encodeURIComponent(["", ...pipes].join("|"))}">${escaped(label)}</span>`;
    }
    const [kind, label] = name.endsWith("[]") ? ["boxes", name.slice(0, -2)] : name.endsWith("=한글") ? ["won", name.slice(0, -3)] : ["field", name];
    return `<span data-output="${kind}:${idOf(label)}">${escaped(label)}</span>`;
  }).join("");

const paragraph = (align) => (text) => (to) => `<p style="text-align: ${align}">${fill(text, to)}</p>`;
/** 가운데 글(「위와 같이 신고합니다.」) */
export const say = paragraph("center");
export const left = paragraph("left");
/** 크기를 정한 글(상장처럼 표가 없는 문서). `**굵게**`는 줄을 통째로 감쌀 때만 쓴다 */
export const text = (size, words, align = "center", color = "") => (at) => {
  const bold = words.startsWith("**");
  const inside = fill(bold ? words.slice(2, -2) : words, at);
  return `<p style="text-align: ${align}"><span style="${color && `color: ${color}; `}font-size: ${size}px">${bold ? `<strong>${inside}</strong>` : inside}</span></p>`;
};
/** 글 둘레에 테두리를 두른 한 장(상장). 그림과 글을 차례로 담는다 */
export const framed = (color, ...parts) => (at) => `<table><tbody><tr><td style="background-color: #ffffff; border-width: 3px; border-style: solid; border-color: ${color}; padding: 28px">${parts.map((part) => part(at)).join("")}</td></tr></tbody></table>`;
/** 앱이 가진 그림(frontend/public/paper-art) */
export const art = (name, width) => () => `<img src="/paper-art/${name}.svg" alt="" width="${width}" data-align="center">`;
/** 오른쪽 글(서명 줄) */
export const sign = paragraph("right");
export const heading = (text) => () => `### ${text}`;
/** 문서 칸(표)이나 안내 칸을 서식째 */
export const whole = (label) => (to) => fill(`{${label}}`, to);
export const gap = () => "<p></p>";
/** 결재란. 디자인을 입은 서류에서는 표지 안에 든다(renderOutput) */
export const stamps = (label) => Object.assign(({ idOf }) => `<div data-output-approval="${idOf(label)}"></div>`, { isStamps: true });

const styled = (text, { size, color }) => `<span style="color: ${color}; font-size: ${size}px"><strong>${text}</strong></span>`;
/** 표지의 칸. 선이 면의 색과 같아야 칸 사이에 흰 줄이 서지 않는다 */
const panel = (inside, color, pad, width) => `<td${width ? ` colwidth="${width}"` : ""} style="background-color: ${color}; vertical-align: middle; border-width: 1px; border-style: solid; border-color: ${color}; padding: ${pad}px">${inside}</td>`;
const ART = 150;
/** 결재란의 너비: 옆의 이름과 단계마다의 칸 */
const stampWidth = (steps, locale) => 52 + steps * (locale === "en" ? 84 : 68);
/** 제목. 디자인이 있으면 「제목 | 그림 | 결재란」이 한 줄로 이어진 표지다 */
export const titled = (text) => (at) => {
  const { look, stamp, steps, locale } = at;
  if (!look) return `<h1 style="text-align: center">${fill(text, at)}</h1>`;
  const { kind, tone, art, kicker } = look;
  const isCover = kind === "cover";
  const [face, letters, small] = isCover ? [tone.deep, "#ffffff", tone.spark] : [tone.soft, tone.main, tone.main];
  const over = isCover ? escaped(kicker) : fill("{@school}", at);
  // 결재란이 넓으면 제목이 꺾이지 않게 글자를 줄인다
  const size = stamp && steps > 1 ? 25 : locale === "en" && text.length > 24 ? 25 : 29;
  const cells = [
    panel(`<p>${styled(over, { size: 13, color: small })}</p><h1>${styled(fill(text, at), { size, color: letters })}</h1>`, face, 18),
    ...(isCover ? [panel(`<img src="/paper-art/${art}.svg" alt="" width="${stamp ? 112 : ART}" data-align="center">`, face, 4, stamp ? 124 : ART + 20)] : []),
    ...(stamp ? [panel(stamp(at), tone.soft, 10, stampWidth(steps, locale))] : []),
  ];
  return `<table><tbody><tr>${cells.join("")}</tr></tbody></table>`;
};
/** 받는 곳. 문서의 마지막 줄 */
export const to = (text) => (at) => `<h2 style="text-align: center">${fill(text, at)}</h2>`;

/**
 * 이름과 값의 표. 한 줄은 `[이름, 값, 이름, 값]`이거나 `[이름, 값]`(한 줄을 다 쓴다). 값을 비우면 이름과 같은 칸이다.
 */
export const rows = (...lines) => (at) => {
  const tone = at.look?.tone;
  const th = (text) =>
    tone
      ? `<th colwidth="${WIDTHS[0]}" style="background-color: ${tone.soft}; border-width: 1px; border-style: solid; border-color: ${tone.line}"><p><span style="color: ${tone.main}">${escaped(text)}</span></p></th>`
      : `<th colwidth="${WIDTHS[0]}" style="${HEAD}"><p>${escaped(text)}</p></th>`;
  const td = (name, value, wide) => `<td${wide ? ` colspan="3" colwidth="${WIDTHS.slice(1).join(",")}"` : ` colwidth="${WIDTHS[1]}"`}><p>${fill(value ?? `{${name}}`, at)}</p></td>`;
  const body = lines.map((line) => {
    const [a, first, b, second] = typeof line === "string" ? [line] : line;
    return `<tr>${th(a)}${td(a, first, !b)}${b ? th(b) + td(b, second) : ""}</tr>`;
  });
  return `<table><tbody>${body.join("")}</tbody></table>`;
};

/** 테두리 없는 줄(공문의 수신·제목, 맨 아래의 결재한 사람). 너비의 합은 656 */
export const lines = (widths, ...cells) => (at) => {
  const cell = (text, order) => `<td colwidth="${widths[order]}" style="border-style: none"><p>${fill(text, at)}</p></td>`;
  return `<table><tbody>${cells.map((line) => `<tr>${line.map(cell).join("")}</tr>`).join("")}</tbody></table>`;
};
/** 답이 없으면 빠지는 테두리 없는 줄(붙임, 회람) */
export const optionalLines = (widths, ...cells) => (at) => {
  const body = cells.map(([name, value]) => `<tr><th colwidth="${widths[0]}" style="background-color: transparent; border-style: none"><p style="text-align: left">${escaped(name)}</p></th><td colwidth="${widths[1]}" style="border-style: none"><p>${fill(value, at)}</p></td></tr>`);
  return `<table><tbody>${body.join("")}</tbody></table>`;
};
export const rule = () => "---";

/**
 * @param {((to: object) => string)[]} parts
 * @param {(label: string) => string} idOf
 * @param {string} [locale]
 * @param {{ look?: object, steps?: number }} [design] 입힐 디자인(outputLooks.js)과 결재 단계의 수
 */
export const renderOutput = (parts, idOf, locale = "ko", { look, steps = 0 } = {}) => {
  const stamp = look && parts.find(({ isStamps }) => isStamps);
  return {
    content: parts
      .filter((part) => part !== stamp)
      .map((part) => part({ idOf, locale, look, stamp, steps }))
      .join("\n\n"),
  };
};
