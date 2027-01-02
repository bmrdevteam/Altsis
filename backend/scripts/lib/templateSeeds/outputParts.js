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
export const text = (size, words, align = "center") => (at) => {
  const bold = words.startsWith("**");
  const inside = fill(bold ? words.slice(2, -2) : words, at);
  return `<p style="text-align: ${align}"><span style="font-size: ${size}px">${bold ? `<strong>${inside}</strong>` : inside}</span></p>`;
};
/** 오른쪽 글(서명 줄) */
export const sign = paragraph("right");
export const heading = (text) => () => `### ${text}`;
/** 문서 칸(표)이나 안내 칸을 서식째 */
export const whole = (label) => (to) => fill(`{${label}}`, to);
export const gap = () => "<p></p>";
/** 결재란 */
export const stamps = (label) => ({ idOf }) => `<div data-output-approval="${idOf(label)}"></div>`;
export const titled = (text) => (at) => `<h1 style="text-align: center">${fill(text, at)}</h1>`;
/** 받는 곳. 문서의 마지막 줄 */
export const to = (text) => (at) => `<h2 style="text-align: center">${fill(text, at)}</h2>`;

/**
 * 이름과 값의 표. 한 줄은 `[이름, 값, 이름, 값]`이거나 `[이름, 값]`(한 줄을 다 쓴다). 값을 비우면 이름과 같은 칸이다.
 */
export const rows = (...lines) => (at) => {
  const th = (text) => `<th colwidth="${WIDTHS[0]}" style="${HEAD}"><p>${escaped(text)}</p></th>`;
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

/** @param {((to: object) => string)[]} parts @param {(label: string) => string} idOf */
export const renderOutput = (parts, idOf, locale = "ko") => ({ content: parts.map((part) => part({ idOf, locale })).join("\n\n") });
