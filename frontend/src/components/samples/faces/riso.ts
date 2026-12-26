import { box, SANS, SANS_FONT, svgArt, svgThumb, TFace } from "./face";

const BLUE = "#2336b8";
const PINK = "#ff6b8b";
/** 망점: 아래로 갈수록 굵어진다 */
const dots = (x0: number, y0: number, cols: number, rows: number, fill: string) =>
  Array.from({ length: cols * rows }, (_, i) => {
    const row = Math.floor(i / cols);
    return `<circle cx="${x0 + (i % cols) * 22 + (row % 2) * 11}" cy="${y0 + row * 19}" r="${(2 + row * 0.62).toFixed(1)}" fill="${fill}"/>`;
  }).join("");
const over = 'style="mix-blend-mode:multiply"';

/** 포스터: 두 가지 잉크를 겹쳐 찍은 벽보. 글씨가 화면을 채우고 구역마다 바탕이 통째로 바뀐다 */
export const riso: TFace<"riso"> = {
  id: "riso",
  main: BLUE,
  colors: { paper: "#fdfcf7", soft: "#fdfcf7", line: BLUE, ink: "#17226f", dim: "#2f3a83", deep: BLUE, on: "#ffffff", spark: PINK, photo: `radial-gradient(circle, ${BLUE} 34%, transparent 36%) 0 0 / 12px 12px, ${PINK}` },
  fonts: `Black+Han+Sans&family=${SANS_FONT}`,
  title: '"Black Han Sans", sans-serif',
  text: SANS,
  weight: 400,
  corner: "0",
  round: "0",
  art: svgArt(900, 760, `<circle cx="560" cy="300" r="280" fill="${PINK}" ${over}/><g ${over}>${dots(300, 330, 28, 22, "#ff8d6b")}</g><path d="M430 120L820 620H200z" fill="#ffd84d" ${over}/>`, "xMaxYMid slice"),
  css: `
.bar { position: relative; z-index: 1; padding-inline: 32px; background: var(--site); color: #fff; } .bar strong { font-weight: 400; font-size: 25px; } .bar nav a { color: #fff; font-size: 16px; } .bar nav a:hover { color: #ffd84d; }
section, footer { padding-inline: max(32px, calc((100% - 1240px) / 2)); }
.cover { min-height: 720px; align-content: end; padding-bottom: 60px; background: var(--paper); color: var(--ink); } .cover .art { left: auto; width: 74%; }
.cover h1 { max-width: none; font-size: clamp(56px, 12.5vw, 176px); line-height: .98; letter-spacing: -.02em; color: var(--site); text-shadow: .035em .03em 0 ${PINK}; }
.cover .kicker { justify-self: start; padding: 6px 16px; background: #ffd84d; color: var(--ink); font-size: 18px; } .cover .lead { max-width: 24em; padding: 12px 16px; background: var(--paper); font-weight: 700; } .cover .more { background: var(--paper); }
h2 { font-size: clamp(38px, 6.4vw, 84px); line-height: 1.04; } h3 { font: 400 26px/1.25 var(--title); } .kicker { font-size: 17px; }
.numbers { padding-block: 34px; background: #ffd84d; } .figures strong { font-size: clamp(44px, 9vw, 124px); } .figures span { color: var(--ink); font-weight: 700; }
.group { background: ${PINK}; color: #101a5c; } .group .kicker, .group p { color: #101a5c; }
.cards { grid-template-columns: 1fr; gap: 0; } .cards > div { display: grid; grid-template-columns: 1fr 1fr; align-items: center; gap: 24px; padding: 24px 0; border-top: 5px solid #101a5c; background: none; } .cards h3 { margin: 0; font-size: clamp(30px, 4.6vw, 56px); }
.story { grid-template-columns: 5fr 7fr; } .story h2 { font-size: clamp(34px, 4.6vw, 60px); } .story .photo { min-height: 480px; box-shadow: 14px 14px 0 #ffd84d; } .flip { grid-template-columns: 7fr 5fr; } .photo { color: transparent; }
.course { background: var(--site); color: #fff; } .course .kicker { color: #ffd84d; } .steps { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 24px; } .steps li { display: block; padding: 18px 0 0; border-top: 5px solid #fff; } .steps b { display: block; margin-bottom: 14px; color: #ffd84d; font: 400 clamp(26px, 2.9vw, 38px)/1.1 var(--title); } .steps p { color: #e2e6ff; }
.gallery { grid-template-columns: 2fr 1fr 1fr; } .gallery .photo { min-height: 330px; } .gallery > div:nth-child(2) .photo { background: radial-gradient(circle, ${PINK} 34%, transparent 36%) 0 0 / 12px 12px, #ffd84d; } .gallery > div:nth-child(3) .photo { background: radial-gradient(circle, #ffd84d 30%, transparent 32%) 0 0 / 12px 12px, var(--site); }
th { font: 400 23px/1.4 var(--title); } th, td, details { border-top-width: 3px; } summary { font: 400 24px/1.4 var(--title); } .ask { background: #ffd84d; } .ask p { color: var(--ink); }
.quote { background: ${PINK}; text-align: left; } .quote blockquote { max-width: none; margin-left: 0; color: #101a5c; font-size: clamp(36px, 6.6vw, 92px); line-height: 1.12; } .quote p { color: #101a5c; font-weight: 700; }
.call { text-align: left; } .call .buttons { justify-content: flex-start; } .call .go { background: #ffd84d; border-color: #ffd84d; color: #101a5c; font-size: 21px; }`,
  narrow: `
.bar { padding-inline: 24px; } .cover .art { width: calc(100% + 64px); margin-inline: -32px; height: 280px !important; }
.cards > div { grid-template-columns: 1fr; gap: 8px; } .story, .flip { grid-template-columns: 1fr; } .story .photo { min-height: 260px; } .gallery { grid-template-columns: 1fr; } .gallery .photo { min-height: 220px; }`,
  thumb: svgThumb(`${box(0, 0, 160, 90, "#fdfcf7")}<circle cx="116" cy="36" r="33" fill="${PINK}"/><g ${over}>${Array.from({ length: 40 }, (_, i) => `<circle cx="${86 + (i % 8) * 9}" cy="${36 + Math.floor(i / 8) * 9}" r="${1.4 + Math.floor(i / 8) * 0.6}" fill="#ff8d6b"/>`).join("")}</g><path d="M106 12l40 54H78z" fill="#ffd84d" ${over}/>${box(9, 36, 70, 15, BLUE)}${box(9, 55, 52, 15, BLUE)}${box(0, 80, 160, 10, BLUE)}`),
};
