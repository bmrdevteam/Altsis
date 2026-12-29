import { box, svgArt, svgThumb, TFace } from "./face";

const INK = "#1c1a17";
const lines = (count: number, draw: (i: number) => string) => Array.from({ length: count }, (_, i) => draw(i)).join("");

/** 동판화처럼 줄의 굵기로 밝기를 낸 해와 들판 */
const plate = `<defs><clipPath id="press-sun"><circle cx="300" cy="190" r="118"/></clipPath><clipPath id="press-hill"><path d="M0 330C90 250 170 262 250 306S420 330 520 236V440H0z"/></clipPath></defs>
${box(0, 0, 520, 440, "#efe9da")}
${lines(44, (i) => box(0, i * 10, 520, 1 + i * 0.05, INK))}
<circle cx="300" cy="190" r="118" fill="#f7f3ea"/><g clip-path="url(#press-sun)">${lines(24, (i) => box(180, 76 + i * 10, 240, 0.6 + i * 0.28, "#9b1c1c"))}</g>
<path d="M0 330C90 250 170 262 250 306S420 330 520 236V440H0z" fill="#f7f3ea"/><g clip-path="url(#press-hill)">${lines(60, (i) => `<path d="M${-260 + i * 14} 440L${-60 + i * 14} 220" stroke="${INK}" stroke-width="${2 + (i % 5) * 0.9}"/>`)}</g>
<path d="M0 372C120 330 220 352 330 384S470 400 520 372V440H0z" fill="${INK}"/>${box(1.5, 1.5, 517, 437, "none", `stroke="${INK}" stroke-width="3"`)}`;

/** 신문: 큰 제호 아래 차례 줄이 놓이고, 구역이 단처럼 옆으로 나란히 선다 */
export const press: TFace<"press"> = {
  id: "press",
  main: "#9b1c1c",
  colors: { paper: "#f7f3ea", soft: "#efe9da", line: "#b9b09b", ink: INK, dim: "#565044", deep: INK, on: "#f7f3ea", spark: "#9b1c1c", photo: "repeating-linear-gradient(0deg, #1c1a1755 0 1.5px, transparent 1.5px 6px), #e6dfcd" },
  fonts: "Noto+Serif+KR:wght@400;700;900",
  title: '"Noto Serif KR", serif',
  text: '"Noto Serif KR", serif',
  weight: 900,
  corner: "0",
  round: "0",
  art: svgArt(520, 440, plate, "xMidYMid slice"),
  css: `
html { background: #f7f3ea; }
body { display: flex; flex-wrap: wrap; max-width: 1240px; margin: 0 auto; padding: 0 24px; }
.bar { flex: 0 0 100%; flex-direction: column; gap: 0; padding: 30px 0 0; text-align: center; }
.bar strong { font-weight: 900; font-size: clamp(34px, 6.4vw, 76px); line-height: 1.2; letter-spacing: .04em; }
.bar nav { justify-content: center; gap: 6px 44px; width: 100%; min-height: 12px; margin-top: 20px; padding: 9px 0; border-top: 5px double var(--ink); border-bottom: 1px solid var(--ink); }
section { flex: 1 1 42%; min-width: 0; padding: 34px 32px 40px; border: 1px solid var(--ink); margin: -1px 0 0 -1px; }
.cover, .numbers, .group, .call { flex-basis: 100%; }
.story, .photos { flex-basis: 55%; } .quote { flex-basis: 28%; }
.cover { grid-template-columns: 7fr 5fr; grid-template-rows: 1fr repeat(4, auto) 1fr; column-gap: 44px; min-height: 0; padding: 40px 0; border-width: 0 0 1px; background: none; color: var(--ink); }
.cover > :not(.art) { grid-column: 1; } .cover .kicker { grid-row: 2; } .cover h1 { grid-row: 3; } .cover .lead { grid-row: 4; } .cover .buttons { grid-row: 5; }
.cover .art { position: static; grid-area: 1 / 2 / -1 / 3; height: 100%; min-height: 400px; }
.cover h1 { font-size: clamp(38px, 5.6vw, 74px); letter-spacing: -.04em; line-height: 1.18; }
.cover .lead { padding-top: 16px; border-top: 1px solid var(--ink); }
.head { margin-bottom: 22px; } .head h2 { font-size: clamp(24px, 2.5vw, 32px); }
.kicker { justify-self: start; padding: 1px 10px; background: var(--site); color: #fff; font-size: 14px; } .cover .kicker { color: #fff; }
.numbers { padding: 18px 0; } .figures { text-align: center; gap: 0; } .figures > div + div { border-left: 1px solid var(--line); } .figures strong { color: var(--ink); }
.cards, .gallery { gap: 0; } .cards > div, .gallery > div { padding: 0 24px; background: none; border-left: 1px solid var(--line); } .cards > div:first-child, .gallery > div:first-child { padding-left: 0; border: 0; }
.gallery { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); } .gallery > div { padding: 0 14px; } .gallery .photo { min-height: 150px; }
.story { display: block; } .story .photo { min-height: 230px; margin-top: 24px; } .story > div:first-child > p { text-align: justify; }
.photo { color: var(--ink); }
.steps li { grid-template-columns: 112px 1fr; gap: 14px; padding: 15px 0; } .steps b { font-size: 17px; } th { width: 104px; } th, td { padding: 13px 8px; }
.quote { display: grid; align-content: center; background: var(--ink); color: var(--paper); } .quote blockquote { font-size: 27px; } .quote p { color: #cfc7b4; }
.call { border-width: 5px 0; border-style: double; background: none; color: var(--ink); }
footer { flex: 0 0 100%; padding-inline: 0; text-align: center; }`,
  narrow: `
body { padding: 0 18px; } section { flex-basis: 100%; padding: 28px 0; margin: 0; border-width: 1px 0 0; } section.cover { padding: 28px 0; }
.cover { grid-template-columns: 1fr; grid-template-rows: none; } .cover .art { grid-area: 6 / 1 / 7 / 2; width: 100%; min-height: 0; margin: 28px 0 0; }
.cards > div, .gallery > div { padding: 18px 0; border: 0; border-top: 1px solid var(--line); } .gallery { grid-template-columns: 1fr; } .quote { margin: 0 -18px; padding: 40px 18px; } .bar nav { gap: 4px 22px; }`,
  thumb: svgThumb(`${box(0, 0, 160, 90, "#f7f3ea")}${box(40, 8, 80, 12, INK)}${box(10, 25, 140, 2, INK)}${box(10, 29, 140, 1, INK)}${box(10, 36, 62, 7, INK)}${box(10, 47, 48, 7, INK)}${box(10, 60, 62, 2, "#8b8475")}${box(10, 66, 62, 2, "#8b8475")}${box(10, 72, 52, 2, "#8b8475")}${box(84, 36, 66, 46, "#d9d1bd")}<circle cx="120" cy="56" r="13" fill="#9b1c1c"/><path d="M84 74q30-16 66-4v12H84z" fill="${INK}"/>`),
};
