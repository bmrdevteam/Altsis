import { box, svgArt, svgThumb, TFace } from "./face";

/** 책등: 너비, 높이, 색. 마지막 권은 비스듬히 기댄다 */
const BOOKS: [w: number, h: number, fill: string][] = [
  [46, 250, "#8a1f3d"], [30, 214, "#d8a25a"], [58, 286, "#3a1420"], [26, 236, "#c9b7ae"], [40, 262, "#5f7470"], [52, 204, "#b4532f"], [24, 272, "#3a1420"], [44, 232, "#e6c79a"], [34, 254, "#8a1f3d"], [60, 220, "#40524f"], [28, 280, "#d8a25a"], [48, 240, "#a88f86"],
];
let left = 20;
const shelf = BOOKS.map(([w, h, fill], i) => {
  const x = left;
  left += w + 3;
  const band = i % 3 === 0 ? box(x, 320 - h + 26, w, 5, "#ffffff66") + box(x, 320 - 40, w, 5, "#ffffff66") : i % 3 === 1 ? box(x + w / 2 - 5, 320 - h + 34, 10, 70, "#ffffff55") : "";
  return box(x, 320 - h, w, h, fill, 'rx="2"') + band;
}).join("");
const art = `${shelf}<g transform="translate(${left + 78} 320) rotate(-17)">${box(-38, -246, 38, 246, "#5f7470", 'rx="2"')}${box(-38, -214, 38, 5, "#ffffff66")}</g>${box(0, 320, 720, 12, "#3a1420")}`;

/** 서재: 메뉴가 왼쪽에 세로로 서고 글은 오른쪽에서 길게 흐른다 */
export const study: TFace<"study"> = {
  id: "study",
  main: "#8a1f3d",
  colors: { paper: "#ffffff", soft: "#f7f1f1", line: "#dccfd0", ink: "#2b1a1f", dim: "#6d595e", deep: "#3a1420", on: "#ffffff", spark: "#d8a25a", photo: "linear-gradient(160deg, #eadcd9, #d9bfb4)" },
  fonts: "Gowun+Batang:wght@400;700&family=Noto+Sans+KR:wght@400;700",
  title: '"Gowun Batang", serif',
  text: 'Pretendard, "Noto Sans KR", system-ui, sans-serif',
  weight: 700,
  corner: "2px",
  round: "2px",
  art: svgArt(720, 332, art, "xMaxYMax meet"),
  css: `
section, footer { padding-inline: clamp(28px, 6vw, 92px); }
.cover { min-height: 700px; align-content: start; padding-top: 92px; padding-bottom: 0; background: var(--soft); color: var(--ink); }
.cover .art { inset: auto 0 0 auto; width: min(560px, 74%); height: 258px; } .cover .kicker { color: var(--site); }
.cover h1 { font-size: clamp(40px, 5.4vw, 70px); }
.head { grid-template-columns: 1fr; padding-bottom: 20px; border-bottom: 1px solid var(--ink); }
.cards { grid-template-columns: 1fr; gap: 0; counter-reset: card; } .cards > div { display: grid; grid-template-columns: 76px minmax(150px, 1fr) 2fr; align-items: baseline; padding: 26px 0; border-bottom: 1px solid var(--line); background: none; counter-increment: card; }
.cards > div::before { content: counter(card); color: var(--spark); font: 700 42px/1 var(--title); } .cards h3 { margin: 0; }
.figures > div { padding: 0 0 0 22px; border-left: 4px solid var(--spark); }
.story { grid-template-columns: 1fr 1fr; padding-right: 0; } .story .head { border: 0; padding: 0; } .story .photo { min-height: 460px; border-radius: 0; }
.flip { padding-right: clamp(28px, 6vw, 92px); padding-left: 0; }
.quote { background: var(--soft); } .call { text-align: left; } .call .buttons { justify-content: flex-start; } .call .go { background: var(--spark); border-color: var(--spark); color: #2b1a1f; }
.gallery > div:nth-child(even) { margin-top: 44px; } .gallery .photo { min-height: 270px; }
@media (min-width: 761px) {
  body { display: grid; grid-template-columns: 250px minmax(0, 1fr); align-content: start; }
  body > * { grid-column: 2; min-width: 0; }
  .bar { grid-column: 1; grid-row: 1 / span 40; flex-direction: column; flex-wrap: nowrap; align-items: flex-start; justify-content: flex-start; gap: 44px; padding: 48px 32px; background: var(--deep); color: #fff; }
  .bar strong { padding-bottom: 28px; border-bottom: 1px solid #ffffff44; font-size: 25px; line-height: 1.45; width: 100%; }
  .bar nav { flex-direction: column; gap: 18px; } .bar nav a { color: #f1e2df; font: 400 18px/1.4 var(--title); } .bar nav a:hover { color: var(--spark); }
}`,
  narrow: `
.bar { background: var(--deep); color: #fff; } .bar nav a { color: #f1e2df; }
section.cover { padding-block: 56px 0; } .cover .art { width: 100%; height: 170px !important; margin: 36px 0 0; }
.cards > div { grid-template-columns: 48px 1fr; } .cards p { grid-column: 2; margin-top: 6px; } .cards > div::before { font-size: 32px; }
.story, .flip { padding-inline: 28px; } .story .photo { min-height: 240px; } .gallery > div:nth-child(even) { margin-top: 0; }`,
  thumb: svgThumb(`${box(0, 0, 160, 90, "#f7f1f1")}${box(0, 0, 40, 90, "#3a1420")}${box(8, 11, 22, 4, "#fff")}${box(8, 27, 15, 2, "#d9bfc2")}${box(8, 34, 18, 2, "#d9bfc2")}${box(8, 41, 13, 2, "#d9bfc2")}${box(52, 14, 56, 7, "#2b1a1f")}${box(52, 26, 42, 7, "#2b1a1f")}${box(88, 48, 8, 38, "#8a1f3d")}${box(97, 54, 6, 32, "#d8a25a")}${box(104, 43, 11, 43, "#3a1420")}${box(116, 51, 6, 35, "#c9b7ae")}${box(123, 47, 9, 39, "#5f7470")}${box(133, 56, 10, 30, "#b4532f")}${box(40, 86, 120, 4, "#3a1420")}`),
};
