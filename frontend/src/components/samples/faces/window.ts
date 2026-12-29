import { box, SANS, SANS_FONT, svgArt, svgThumb, svgUrl, TFace } from "./face";

const INK = "#1d1b4b";
const pane = (x: number, y: number, w: number, h: number, bar: string, inside: string) =>
  `${box(x + 8, y + 8, w, h, INK, 'rx="10"')}${box(x, y, w, h, "#fff", `rx="10" stroke="${INK}" stroke-width="3"`)}<path d="M${x} ${y + 34}v-24a10 10 0 0 1 10-10h${w - 20}a10 10 0 0 1 10 10v24z" fill="${bar}" stroke="${INK}" stroke-width="3"/>${[0, 1, 2].map((i) => `<circle cx="${x + 20 + i * 18}" cy="${y + 17}" r="5.5" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`).join("")}<g transform="translate(${x} ${y + 34})">${inside}</g>`;
const paint = `<path d="M30 176C60 70 120 60 150 116s90 60 130-50" fill="none" stroke="#ff7eb0" stroke-width="22" stroke-linecap="round"/><circle cx="240" cy="150" r="26" fill="#ffd64a"/><path d="M60 40l34 14-24 26z" fill="#5fd3a5"/>`;
const tune = `${[46, 92, 128, 70, 110, 54, 84, 132, 60].map((h, i) => box(24 + i * 22, 150 - h, 14, h, i % 2 ? "#7a6bff" : "#5fd3a5", 'rx="4"')).join("")}`;
const face = `<circle cx="95" cy="70" r="46" fill="#ffd64a" stroke="${INK}" stroke-width="3"/><path d="M78 58v10M112 58v10M72 80q23 26 46 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
const tiles = svgUrl(40, 40, "<path d='M0 .5H40M.5 0V40' stroke='#fff' stroke-opacity='.4'/>");

/** 창문: 바탕 화면에 창이 여럿 떠 있다. 구역마다 제목 줄이 달린 창 하나 */
export const windowFace: TFace<"window"> = {
  id: "window",
  main: "#5546d6",
  colors: { paper: "#ffffff", soft: "#f1efff", line: "#cfcaf2", ink: INK, dim: "#4f4c7c", deep: "#5546d6", on: "#ffffff", spark: "#ffd64a", photo: "linear-gradient(135deg, #ff9cc2 0 33%, #ffd64a 33% 66%, #5fd3a5 66%)" },
  fonts: `Bagel+Fat+One&family=${SANS_FONT}`,
  title: '"Bagel Fat One", sans-serif',
  text: SANS,
  weight: 400,
  corner: "10px",
  round: "10px",
  art: svgArt(620, 560, `${pane(210, 20, 340, 270, "#ff9cc2", paint)}${pane(30, 250, 250, 214, "#5fd3a5", tune)}${pane(330, 322, 190, 184, "#b9b0ff", face)}<path d="M560 250l0 62 15-14 11 26 13-6-11-25 21-2z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`),
  css: `
body { display: flex; flex-wrap: wrap; align-items: stretch; gap: 34px; padding: 0 max(28px, calc((100% - 1240px) / 2)) 34px; background: ${tiles}, #8ecbff; }
.bar { flex: 1 1 100%; margin: 0 calc(50% - 50vw); padding: 11px 28px; border-bottom: 3px solid var(--ink); } .bar strong { font-weight: 400; font-size: 23px; color: var(--site); } .bar nav { gap: 6px; } .bar nav a { padding: 4px 14px; border-radius: 7px; } .bar nav a:hover { background: var(--ink); color: #fff; }
section { position: relative; flex: 1 1 40%; min-width: 0; padding: 78px 38px 40px; border: 3px solid var(--ink); border-radius: 12px; background: #fff; box-shadow: 9px 9px 0 var(--ink); }
section::before { content: ""; position: absolute; inset: 0 0 auto; height: 42px; border-bottom: 3px solid var(--ink); border-radius: 8px 8px 0 0; background: radial-gradient(circle at 24px 20px, #fff 5.5px, var(--ink) 6px 8px, transparent 8.5px), radial-gradient(circle at 46px 20px, #fff 5.5px, var(--ink) 6px 8px, transparent 8.5px), radial-gradient(circle at 68px 20px, #fff 5.5px, var(--ink) 6px 8px, transparent 8.5px), var(--tab, #ff9cc2); }
section:nth-of-type(3n) { --tab: #ffd64a; } section:nth-of-type(3n + 1) { --tab: #5fd3a5; }
.head { margin-bottom: 26px; } .head .kicker { position: absolute; top: 7px; left: 92px; color: var(--ink); }
.cover { flex: 1 1 100%; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr repeat(4, auto) 1fr; min-height: 560px; padding: 20px 0; border: 0; box-shadow: none; background: none; color: var(--ink); overflow: visible; } .cover::before { display: none; } .cover > :not(.art) { grid-column: 1; } .cover .kicker { grid-row: 2; } .cover h1 { grid-row: 3; } .cover .lead { grid-row: 4; } .cover .buttons { grid-row: 5; } .cover .art { position: static; grid-area: 1 / 2 / -1 / 3; height: 540px; }
.cover .kicker { justify-self: start; padding: 5px 16px; border: 3px solid var(--ink); border-radius: 8px; background: #ffd64a; color: var(--ink); } .cover h1 { font-size: clamp(46px, 7vw, 92px); line-height: 1.08; } .cover .lead { font-weight: 500; }
h2 { font-size: clamp(28px, 3.2vw, 40px); }
.go, .more { border: 3px solid var(--ink); box-shadow: 4px 4px 0 var(--ink); } .more { background: #fff; color: var(--ink); } .go:active, .more:active { translate: 4px 4px; box-shadow: none; }
.group, .story { flex-basis: 100%; } .numbers { flex-basis: 100%; padding-bottom: 26px; padding-top: 66px; } .figures { text-align: center; } .photos { flex-basis: 54%; } .quote, .call { flex-basis: 28%; }
.cards > div { border: 3px solid var(--ink); background: #fff0f6; } .cards > div:nth-child(2) { background: #fff7d6; } .cards > div:nth-child(3) { background: #e2f8ee; }
.gallery { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); } .gallery .photo { min-height: 160px; } .photo { border: 3px solid var(--ink); color: var(--ink); } .gallery > div:nth-child(2) .photo { background: linear-gradient(45deg, #7a6bff 0 40%, #8ecbff 40% 70%, #fff 70%); } .gallery > div:nth-child(3) .photo { background: radial-gradient(circle at 50% 110%, #ff9cc2 0 40%, #ffd64a 40% 62%, #5fd3a5 62%); }
.steps li { grid-template-columns: 118px 1fr; gap: 16px; padding: 14px 0; } .steps b { justify-self: start; align-self: start; padding: 1px 10px; border-radius: 7px; background: var(--soft); font: 700 16px/1.8 var(--text); } .steps li:first-child, tr:first-child > *, details:first-child { border-top: 0; } th { width: 108px; }
.quote { display: grid; align-content: center; } .quote blockquote { font-size: clamp(24px, 2.7vw, 34px); } .call { display: grid; align-content: center; background: var(--site); } .call .go { background: #ffd64a; color: var(--ink); }
footer { flex: 1 1 100%; padding: 6px 0 0; color: var(--ink); font-weight: 500; }`,
  narrow: `
body { gap: 24px; padding: 0 16px 24px; } .bar { margin: 0 -16px; padding-inline: 18px; } section { flex-basis: 100%; padding: 66px 22px 30px; box-shadow: 6px 6px 0 var(--ink); }
section.cover { grid-template-columns: 1fr; grid-template-rows: none; padding: 16px 0 0; } .cover .art { grid-area: 6 / 1 / 7 / 2; width: 100%; height: 320px !important; margin: 26px 0 0; } .steps li { grid-template-columns: 1fr; }`,
  thumb: svgThumb(`${box(0, 0, 160, 90, "#8ecbff")}${box(0, 0, 160, 9, "#fff")}${box(0, 9, 160, 1.5, INK)}${box(9, 28, 52, 10, INK, 'rx="5"')}${box(9, 43, 38, 10, INK, 'rx="5"')}<g transform="translate(72 16) scale(.135)">${pane(210, 20, 340, 270, "#ff9cc2", paint)}${pane(30, 250, 250, 214, "#5fd3a5", tune)}${pane(330, 322, 190, 184, "#b9b0ff", face)}</g>`),
};
