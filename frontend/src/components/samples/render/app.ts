import type { TSiteLook } from "components/sitePage/siteLook";
import type { TSkin } from "../skins";
import type { TAppContent, TAppTable } from "../types";
import { fontsUrl } from "./site";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 어느 웹앱에나 같은 부품. 화면의 짜임은 웹앱마다 제 스타일(css)에 적는다 */
const BASE = `
* { box-sizing: border-box; }
html { height: 100%; }
body { display: flex; flex-direction: column; min-height: 100%; margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 var(--text); word-break: keep-all; overflow-wrap: anywhere; }
h1, h2, h3, p, ul, ol { margin: 0; padding: 0; } ul, ol { list-style: none; }
h1, h2, h3, .title { font-family: var(--title); font-weight: var(--weight); line-height: 1.25; }
.top { position: relative; flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 24px; padding: 16px clamp(16px, 3vw, 36px); }
.top h1 { font-size: 22px; }
main { flex: 1; display: grid; width: 100%; max-width: 1320px; min-height: 0; margin: 0 auto; padding: clamp(14px, 2.4vw, 30px) clamp(14px, 3vw, 36px); gap: clamp(14px, 2vw, 24px); }
main > * { min-width: 0; }
footer { padding: 6px 24px 20px; color: var(--dim); font-size: 14px; text-align: center; }
button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
button:disabled { opacity: .4; cursor: default; }
:focus-visible { outline: 3px solid var(--site); outline-offset: 3px; }
.tile { padding: clamp(16px, 2.2vw, 28px); border: var(--edge); border-radius: var(--corner); background: var(--paper); box-shadow: var(--drop); color: var(--ink); }
.btn { min-height: 48px; padding: 11px 24px; border: 2px solid var(--site); border-radius: min(var(--round), 99px); background: var(--site); color: var(--onsite); font-weight: 700; line-height: 1.3; }
.btn.sub { border-color: var(--line); background: var(--paper); color: var(--ink); }
.chip { min-height: 44px; padding: 7px 17px; border: 2px solid var(--line); border-radius: min(var(--round), 99px); background: var(--paper); color: var(--ink); font-weight: 700; line-height: 1.3; }
.chip[aria-pressed=true] { border-color: var(--site); background: var(--site); color: var(--onsite); }
.btn:not(:disabled):hover, .chip:hover { filter: brightness(1.06); }
.field { width: 100%; min-height: 44px; padding: 9px 14px; border: 2px solid var(--line); border-radius: min(var(--round), 14px); background: var(--paper); color: var(--ink); font: 16px/1.6 var(--text); }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.mid { justify-content: center; text-align: center; }
.stack { display: grid; align-content: start; gap: 14px; }
.dim { color: var(--dim); } .small { font-size: 15px; }
.c1 { background: var(--c1); color: var(--t1); } .c2 { background: var(--c2); color: var(--t2); } .c3 { background: var(--c3); color: var(--t3); } .c4 { background: var(--c4); color: var(--t4); }
summary { min-height: 44px; padding: 9px 0; font-weight: 700; cursor: pointer; }
[hidden] { display: none !important; }
.data { margin: 22px clamp(14px, 3vw, 36px) 0; padding: 22px; border: 2px dashed var(--line); background: var(--paper); color: var(--ink); }
.data h2 { margin-top: 18px; font-size: 20px; } .data table { width: 100%; margin-top: 8px; border-collapse: collapse; } .data th, .data td { padding: 9px 11px; border: 1px solid var(--line); text-align: left; vertical-align: top; } .data th { background: var(--soft); }
.on .data { display: none; }
@media print { .btn, .chip, details, footer { display: none; } }
@media (prefers-reduced-motion: reduce) { *, ::before, ::after { transition-duration: .01s !important; animation-duration: .01s !important; } }`;

/** 웹앱마다 앞에 놓는 도구. 표(.data)에 적은 내용을 읽고 그 표를 숨긴다 */
const TOOLS = `document.body.classList.add("on");
const $ = (query) => document.querySelector(query);
const $$ = (query) => [...document.querySelectorAll(query)];
const rowsOf = (id) => $$("#data-" + id + " tbody tr").map((row) => [...row.cells].map((cell) => cell.textContent.trim())).filter((row) => row[0]);
const namesOf = (id) => rowsOf(id).flat().join(",").split(",").map((name) => name.trim()).filter(Boolean);
const make = (tag, className = "", text = "", more = {}) => Object.assign(document.createElement(tag), { className, textContent: text }, more);
const mix = (list) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const tone = (i) => " c" + ((i % 4) + 1);
const ring = (...notes) => {
  try {
    const audio = (ring.audio ||= new (window.AudioContext || window.webkitAudioContext)());
    notes.forEach((note, i) => {
      const sound = audio.createOscillator(), volume = audio.createGain(), at = audio.currentTime + i * 0.16;
      sound.frequency.value = note;
      volume.gain.setValueAtTime(0.2, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
      sound.connect(volume).connect(audio.destination);
      sound.start(at);
      sound.stop(at + 0.3);
    });
  } catch { /* 소리를 낼 수 없는 기기 */ }
};
`;

const table = ({ id, title, head, rows }: TAppTable) => `<h2>${escape(title)}</h2>
<table id="data-${id}"><thead><tr>${head.map((text) => `<th>${escape(text)}</th>`).join("")}</tr></thead><tbody>
${rows.map((row) => `<tr>${row.map((text) => `<td>${escape(text)}</td>`).join("")}</tr>`).join("\n")}
</tbody></table>`;

const GUIDE = "이 표를 고치면 웹앱의 내용이 바뀝니다. 줄을 늘리려면 줄을 고르고 「복제」를 누르세요. 글을 보거나 「실행」을 누르면 이 표는 숨고 웹앱이 움직입니다.";

/** 웹앱에 입힐 것. 짜임(BASE와 웹앱마다의 css)은 그대로 두고 색·글꼴·판의 모양만 바꾼다 */
export const appLook = (skin: TSkin): TSiteLook => {
  const values = {
    onsite: skin.onMain, bg: skin.bg, paper: skin.paper, soft: skin.soft, line: skin.line, ink: skin.ink, dim: skin.dim,
    title: skin.title, text: skin.text, weight: skin.weight, corner: skin.corner, edge: skin.edge, drop: skin.drop,
    // 단추에는 삐뚤빼뚤한 모서리를 쓰지 않는다
    round: skin.corner.includes("/") ? "12px" : skin.corner,
    ...Object.fromEntries(skin.tones.flatMap(([fill, text], i) => [[`c${i + 1}`, fill], [`t${i + 1}`, text]])),
  };
  // --site는 홈페이지 편집기의 「대표 색」이 고치는 값이다
  const root = `:root { --site: ${skin.main}; ${Object.entries(values).map(([key, value]) => `--${key}: ${value};`).join(" ")} }`;
  return { id: skin.id, css: `${root}${skin.css}`, fonts: fontsUrl(skin.fonts), art: "" };
};

/** 내용에 스타일을 입힌 웹앱 한 장 */
export const drawApp = ({ name, side = "", data, html, foot, css, script }: TAppContent, skin: TSkin): string => {
  const { css: look, fonts } = appLook(skin);
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)}</title>
<link rel="stylesheet" href="${escape(fonts)}">
<style>${BASE}${css}</style>
<style data-skin="${skin.id}">${look}</style>
</head>
<body>
<header class="top"><h1>${escape(name)}</h1>${side}</header>
<section class="data"><p>${GUIDE}</p>
${data.map(table).join("\n")}
</section>
<main>${html}</main>
<footer>${escape(foot)}</footer>
<script>${TOOLS}${script}</script>
</body>
</html>`;
};
