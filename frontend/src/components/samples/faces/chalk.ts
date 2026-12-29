import { svgArt, svgThumb, svgUrl, TFace } from "./face";

const line = (d: string, color = "#f4f3ea", width = 4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const YELLOW = "#ffe07a";
const RED = "#ffab9e";
const BLUE = "#a5d8f3";
/** 칠판에 그린 것들: 행성, 전구, 삼각형, 포물선, 싹, 종이비행기 */
const doodles = `<g>
${line("M150 150a52 52 0 1 0 104 0a52 52 0 1 0-104 0", YELLOW, 5)}${line("M112 176C90 204 170 196 226 160S310 104 288 98", YELLOW)}${line("M172 130q20-14 44-4M166 156q30-10 60-2", YELLOW, 3)}
<g transform="translate(0 -44)">${line("M96 430L96 300 262 430zM96 412h18v18", BLUE, 5)}${line("M150 340a26 26 0 0 1 18 20", BLUE, 3)}</g>
<g transform="translate(-196 160) scale(.8)">${line("M330 520V330M300 500H480M318 344l12-16 12 16M466 488l16 12-16 12", "#f4f3ea", 4)}${line("M336 494C370 340 420 340 462 494", RED, 5)}</g>
${line("M1034 110a54 54 0 1 1 72 50c-6 8-8 16-8 26h-34c0-12-3-20-10-28a54 54 0 0 1-20-48zM1066 200h30M1070 214h22M1080 160v-34l-12-12M1082 126l12-12", YELLOW, 5)}${line("M1000 60l-18-14M1080 32V12M1164 62l18-14M994 124h-22M1170 124h22", YELLOW)}
<g transform="translate(96 0)">${line("M930 350L1130 270 1050 430 1016 372zM1016 372L1130 270", "#f4f3ea", 5)}${line("M990 410C940 450 890 440 850 480", BLUE, 3).replace("/>", ' stroke-dasharray="3 15"/>')}</g>
${line("M1150 540V440M1150 480c-44 0-54-26-54-44 34 0 54 14 54 44zM1150 462c0-34 22-48 54-48 0 30-18 48-54 48z", "#b9e39a", 5)}${line("M1100 542h100", "#f4f3ea")}</g>`;
const rule = svgUrl(600, 12, "<path d='M4 7C90 3 180 9 270 6S480 4 596 7' fill='none' stroke='#f4f3ea' stroke-opacity='.65' stroke-width='3' stroke-linecap='round' stroke-dasharray='90 3 160 2 60 4'/>");

/** 칠판: 나무 테를 두른 칠판을 반으로 나누어 쓴다. 분필 그림과 손글씨 */
export const chalk: TFace<"chalk"> = {
  id: "chalk",
  main: "#ffe07a",
  colors: { paper: "#25483c", soft: "transparent", line: "#f4f3ea55", ink: "#f4f3ea", dim: "#d3ddd2", deep: "#1c382e", on: "#f4f3ea", spark: "#ffab9e", photo: "linear-gradient(150deg, #f7f5ec, #dfe5da)" },
  fonts: "Nanum+Pen+Script&family=Gowun+Dodum",
  title: '"Nanum Pen Script", cursive',
  text: '"Gowun Dodum", sans-serif',
  weight: 400,
  corner: "14px 200px 16px 180px / 180px 14px 200px 16px",
  round: "255px 15px 225px 15px / 15px 225px 15px 255px",
  art: svgArt(1280, 600, doodles),
  css: `
html { background: #a8753f; }
body { display: flex; flex-wrap: wrap; margin: 16px; border-radius: 6px; background: radial-gradient(ellipse at 20% 8%, #ffffff14, transparent 40%), radial-gradient(ellipse at 84% 34%, #ffffff10, transparent 36%), radial-gradient(ellipse at 30% 70%, #ffffff12, transparent 40%), #25483c; box-shadow: 0 0 0 3px #7b5229, inset 0 0 30px #0006; }
.bar, footer { flex: 1 1 100%; background: none; } .bar { padding-inline: 44px; } .bar strong { font: 400 34px var(--title); } .bar nav a { font: 400 26px var(--title); }
section { position: relative; flex: 1 1 44%; min-width: 0; padding: 54px 52px; background: ${rule} center top / 92% 12px no-repeat; }
.cover, .numbers, .group, .story, .call { flex-basis: 100%; }
.cover { justify-items: center; min-height: 600px; padding: 40px 24px 70px; text-align: center; background: none; } .cover .art { height: 100%; } .cover .kicker { font: 400 30px var(--title); }
h1 { font-size: clamp(64px, 9.4vw, 128px); line-height: .98; letter-spacing: -.01em; } h2 { font-size: clamp(44px, 5vw, 62px); line-height: 1.05; } h3 { font: 400 34px/1.15 var(--title); } .cover .lead { max-width: 24em; }
.kicker { color: var(--spark); font: 400 28px/1.2 var(--title); }
.go, .more { padding: 8px 28px; background: none; border: 3px solid var(--site); color: var(--site); font: 400 30px/1.2 var(--title); } .more { border-color: currentColor; color: var(--ink); } .go:hover, .more:hover { background: #ffffff1f; } .buttons { justify-content: center; }
.head { gap: 2px; margin-bottom: 26px; } .group > .head, .group { text-align: center; } .figures { text-align: center; } .figures strong { font-size: clamp(56px, 7vw, 92px); }
.cards { gap: 28px; } .cards > div { padding: 34px 30px; border: 3px solid #f4f3ea; } .cards > div:nth-child(1) { border-color: #ffe07a; } .cards > div:nth-child(2) { border-color: #a5d8f3; } .cards > div:nth-child(3) { border-color: #ffab9e; }
.photo { position: relative; border-radius: 2px; color: #4a5a50; box-shadow: 0 5px 12px #0005; rotate: -1.2deg; } .photo::before { content: ""; position: absolute; top: 12px; left: calc(50% - 11px); width: 22px; height: 22px; border-radius: 50%; background: #d64533; box-shadow: 0 2px 3px #0006; } .gallery > div:nth-child(2) .photo { rotate: 1.4deg; } .gallery > div:nth-child(2) .photo::before { background: #2f79b9; }
.gallery { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); } .gallery .photo { min-height: 180px; }
.steps b, th { font: 400 31px/1.2 var(--title); } .steps li { grid-template-columns: 138px 1fr; gap: 18px; padding: 16px 0; } .steps li, th, td, details { border-top: 2px dashed var(--line); } th { width: 124px; } td { padding-top: 21px; } summary { font: 400 31px/1.25 var(--title); }
.quote { display: grid; align-content: center; } .quote blockquote { color: #ffe07a; font-size: clamp(42px, 5vw, 62px); line-height: 1.12; } .call { padding-block: 70px; }
footer { padding-block: 26px 34px; text-align: center; }`,
  narrow: `
body { margin: 10px; } section { flex-basis: 100%; padding: 44px 22px; } .bar { padding-inline: 22px; } section.cover { padding: 24px 22px 20px; } .cover .art { height: 170px !important; width: calc(100% + 20px); margin: 28px -10px 0; } .steps li { grid-template-columns: 1fr; }`,
  thumb: svgThumb(`<rect width="160" height="90" fill="#a8753f"/><rect x="6" y="6" width="148" height="78" rx="2" fill="#25483c"/>${line("M44 30q20-6 72 0M54 44q20-4 50 0", "#f4f3ea", 7)}${line("M66 60h28q4 6 0 11H66q-4-5 0-11z", YELLOW, 2)}${line("M18 26a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 32q14 4 30-10", YELLOW, 2)}${line("M16 72V52l24 20z", BLUE, 2)}${line("M120 62l24-10-9 20-5-8z", "#f4f3ea", 2)}${line("M132 40v-14M132 32q-9 0-9-8 9 0 9 8zM132 29q0-8 9-8 0 8-9 8z", "#b9e39a", 2)}`),
};
