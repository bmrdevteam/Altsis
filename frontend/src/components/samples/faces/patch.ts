import { box, SANS, SANS_FONT, svgArt, svgThumb, TFace } from "./face";

/** 조각보 한 장. 칸의 크기가 모두 다르고, 이은 자리에 땀이 보인다 */
const CLOTH: [x: number, y: number, w: number, h: number, fill: string][] = [
  [0, 0, 150, 200, "#f2c14e"], [150, 0, 210, 110, "#2f5d8c"], [360, 0, 120, 240, "#d9566b"], [480, 0, 160, 130, "#f8f6ef"],
  [150, 110, 90, 200, "#f8f6ef"], [240, 110, 120, 90, "#9bb887"], [480, 130, 70, 190, "#f2c14e"], [550, 130, 90, 110, "#8a6ea0"],
  [0, 200, 150, 90, "#d9566b"], [240, 200, 120, 160, "#e9a5a0"], [360, 240, 120, 150, "#2f5d8c"], [550, 240, 90, 200, "#9bb887"],
  [0, 290, 60, 230, "#9bb887"], [60, 290, 90, 110, "#2f5d8c"], [150, 310, 90, 210, "#8a6ea0"], [60, 400, 90, 120, "#f8f6ef"],
  [240, 360, 120, 160, "#f2c14e"], [360, 390, 190, 130, "#f8f6ef"], [480, 320, 70, 70, "#d9566b"], [550, 440, 90, 80, "#d9566b"],
];
const cloth = CLOTH.map(([x, y, w, h, fill]) => box(x, y, w, h, fill) + box(x + 5, y + 5, w - 10, h - 10, "none", 'stroke="#ffffff" stroke-opacity=".6" stroke-width="1.6" stroke-dasharray="7 5"')).join("");
const weave = CLOTH.map(([x, y, w, h]) => `<path d="M${x} ${y + h}L${x + w} ${y}" stroke="#fff" stroke-opacity=".13" stroke-width="${Math.min(w, h) / 2}"/>`).join("");

/** 조각보: 구역마다 빛깔이 다른 천 조각이 되어 서로 맞물린다 */
export const patch: TFace<"patch"> = {
  id: "patch",
  main: "#2f5d8c",
  colors: { paper: "#ffffff", soft: "#ffffffaa", line: "#23304126", ink: "#233041", dim: "#4b586a", deep: "#2f5d8c", on: "#ffffff", spark: "#d9566b", photo: "conic-gradient(from 90deg at 62% 40%, #f2c14e 25%, #2f5d8c 0 50%, #9bb887 0 75%, #d9566b 0)" },
  fonts: SANS_FONT,
  title: SANS,
  text: SANS,
  weight: 700,
  corner: "0",
  round: "0",
  art: svgArt(640, 520, `<defs><clipPath id="patch-edge">${box(0, 0, 640, 520, "#000")}</clipPath></defs><g clip-path="url(#patch-edge)">${cloth}${weave}</g>`, "xMidYMid slice"),
  css: `
html { background: #dfe5e6; }
body { display: flex; flex-wrap: wrap; gap: 10px; max-width: 1360px; margin: 0 auto; padding: 10px; background: none; }
.bar, footer { flex: 1 1 100%; padding-inline: 38px; background: #fff; }
section { position: relative; flex: 1 1 40%; min-width: 0; padding: 54px 46px; background: #fff; }
section::after, .bar::after { content: ""; position: absolute; inset: 7px; border: 2px dashed #23304130; pointer-events: none; } .bar { position: relative; padding-block: 24px; }
.cover { flex-basis: 100%; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr repeat(4, auto) 1fr; column-gap: 40px; min-height: 580px; padding: 0 0 0 60px; background: #fff; color: var(--ink); }
.cover > :not(.art) { grid-column: 1; justify-self: start; } .cover .kicker { grid-row: 2; } .cover h1 { grid-row: 3; } .cover .lead { grid-row: 4; } .cover .buttons { grid-row: 5; } .cover .art { position: static; grid-area: 1 / 2 / -1 / 3; min-height: 580px; } .cover::after { display: none; }
.cover h1 { font-size: clamp(38px, 5vw, 66px); } .cover .kicker { color: var(--spark); }
.group { flex-basis: 62%; background: #fbe7b2; } .numbers { flex-basis: 24%; display: grid; align-content: center; background: #2f5d8c; color: #fff; }
.numbers .figures { grid-template-columns: 1fr; } .numbers strong { color: #fff; } .numbers span { color: #dbe7f3; }
.story { flex-basis: 100%; background: #fff; } .story .photo { min-height: 400px; } .course { background: #dbe8d2; } .photos { flex-basis: 52%; background: #f7d9d8; }
.quote { flex-basis: 30%; display: grid; align-content: center; background: #6d5383; color: #fff; } .quote p { color: #e7dcef; } .quote blockquote { font-size: clamp(24px, 2.6vw, 34px); }
.info { background: #d6e3ef; } .ask { background: #ebe2f1; } .call { flex-basis: 30%; display: grid; align-content: center; background: #c23f55; } .call .go { background: #fff; border-color: #fff; color: #a92f44; }
.numbers::after, .quote::after, .call::after { border-color: #ffffff66; }
.head { margin-bottom: 26px; } .kicker { color: #a92f44; } .cards { gap: 10px; } .cards > div { padding: 24px 22px; }
.gallery { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); } .gallery .photo { min-height: 170px; } .gallery > div:nth-child(2) div.photo { rotate: 180deg; } .photo { color: transparent; }
.steps li { grid-template-columns: 124px 1fr; gap: 16px; padding: 18px 0; } th { width: 112px; } .steps li, th, td, details { border-color: #23304133; }
footer { padding-block: 26px; }`,
  narrow: `
section { flex-basis: 100%; padding: 40px 28px; } section.cover { grid-template-columns: 1fr; grid-template-rows: none; padding: 44px 28px 0; }
.cover .art { grid-area: 6 / 1 / 7 / 2; width: calc(100% + 56px); min-height: 0; margin: 32px -28px 0; } .numbers .figures { grid-template-columns: repeat(auto-fit, minmax(80px, 1fr)); }`,
  thumb: svgThumb(`${box(0, 0, 160, 90, "#dfe5e6")}${box(4, 4, 78, 48, "#fff")}${box(12, 14, 46, 6, "#233041")}${box(12, 25, 34, 6, "#233041")}${box(84, 4, 34, 22, "#f2c14e")}${box(120, 4, 36, 30, "#d9566b")}${box(84, 28, 34, 24, "#2f5d8c")}${box(120, 36, 36, 16, "#9bb887")}${box(4, 54, 50, 32, "#fbe7b2")}${box(56, 54, 26, 32, "#6d5383")}${box(84, 54, 72, 32, "#dbe8d2")}<path d="M7 57h44v26H7zM87 57h66v26H87zM7 7h72v42H7z" fill="none" stroke="#23304155" stroke-dasharray="3 2"/>`),
};
