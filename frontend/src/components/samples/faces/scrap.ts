import { box, svgArt, svgThumb, svgUrl, TFace } from "./face";

const tape = (x: number, y: number, turn: number, fill: string) => `<g transform="translate(${x} ${y}) rotate(${turn})">${box(-58, -15, 116, 30, fill, 'fill-opacity=".82"')}<path d="M-46-15v30M-30-15v30M-14-15v30M2-15v30M18-15v30M34-15v30M50-15v30" stroke="#fff" stroke-opacity=".45" stroke-width="5"/></g>`;
/** 즉석 사진 세 장 */
const shot = (x: number, y: number, turn: number, inside: string) => `<g transform="translate(${x} ${y}) rotate(${turn})">${box(-118, -136, 244, 290, "#4b382422")}${box(-124, -144, 248, 290, "#ffffff")}<svg x="-108" y="-128" width="216" height="206" viewBox="0 0 216 206">${inside}</svg></g>`;
const hill = `${box(0, 0, 216, 206, "#a9d8e6")}<circle cx="160" cy="52" r="24" fill="#fff3c4"/><path d="M0 130q60-50 116-8t100-14v98H0z" fill="#7cb06b"/><path d="M0 168q70-34 130-6t86-8v52H0z" fill="#4c8a55"/>`;
const plant = `${box(0, 0, 216, 206, "#f9d8c2")}${box(0, 150, 216, 56, "#e2a988")}<path d="M108 128C70 96 72 52 104 34c12 34 10 62 4 94zM110 128c36-22 60-52 52-84-34 10-52 44-52 84z" fill="#3f7d58"/><path d="M76 126h64l-9 54H85z" fill="#c8553d"/>`;
const desk = `${box(0, 0, 216, 206, "#cdd6f0")}${box(28, 60, 74, 102, "#ffffff")}${box(40, 76, 50, 6, "#8392c4")}${box(40, 92, 50, 6, "#8392c4")}${box(40, 108, 32, 6, "#8392c4")}<circle cx="150" cy="112" r="34" fill="#f3b93f"/>${box(0, 162, 216, 44, "#8b6a4e")}`;
const grain = svgUrl(120, 120, "<g fill='#7d5a34' fill-opacity='.18'><circle cx='12' cy='30' r='1.4'/><circle cx='66' cy='14' r='1'/><circle cx='98' cy='58' r='1.6'/><circle cx='38' cy='84' r='1.1'/><circle cx='82' cy='104' r='1.3'/><path d='M20 60l9 3M70 40l7-4M104 92l6 5' stroke='#fff' stroke-opacity='.5'/></g>");

/** 스크랩북: 갈색 종이 위에 사진과 쪽지를 테이프로 붙였다 */
export const scrap: TFace<"scrap"> = {
  id: "scrap",
  main: "#0f6469",
  colors: { paper: "#e0c9a4", soft: "#ffffff", line: "#cdbb9b", ink: "#33291d", dim: "#5e503d", deep: "#0f6469", on: "#ffffff", spark: "#e2654a", photo: "linear-gradient(160deg, #a9d8e6 0 52%, #7cb06b 52% 78%, #4c8a55 78%)" },
  fonts: "Gaegu:wght@400;700&family=Gowun+Dodum",
  title: '"Gaegu", cursive',
  text: '"Gowun Dodum", sans-serif',
  weight: 700,
  corner: "2px",
  round: "255px 15px 225px 15px / 15px 225px 15px 255px",
  art: svgArt(640, 560, `${shot(180, 190, -9, hill)}${shot(450, 220, 7, plant)}${shot(300, 384, 2, desk)}${tape(176, 46, -14, "#f3b93f")}${tape(462, 76, 10, "#e2654a")}${tape(300, 240, -3, "#6fb3b8")}`),
  css: `
body { background: ${grain}, #e0c9a4; } .bar { background: none; padding-block: 26px 10px; } .bar strong { padding: 2px 18px; background: #fff; font-size: 28px; rotate: -1.5deg; box-shadow: 1px 3px 5px #4b382433; } .bar nav a { font: 700 21px var(--title); }
section { padding-block: 34px; }
h1 { font-size: clamp(44px, 5.7vw, 76px); line-height: 1.12; letter-spacing: -.05em; } h2 { font-size: clamp(36px, 4.4vw, 52px); } h3 { font-size: 28px; }
.cover { grid-template-columns: 1.15fr 1fr; grid-template-rows: 1fr repeat(4, auto) 1fr; min-height: 620px; background: none; color: var(--ink); } .cover > :not(.art) { grid-column: 1; } .cover .kicker { grid-row: 2; } .cover h1 { grid-row: 3; } .cover .lead { grid-row: 4; } .cover .buttons { grid-row: 5; } .cover .art { position: static; grid-area: 1 / 2 / -1 / 3; height: 560px; }
.cover .kicker { justify-self: start; padding: 4px 16px; background: #f3b93f; color: var(--ink); rotate: -2deg; } .cover .more { background: #fff; }
.go, .more { font: 700 23px/1.2 var(--title); }
.head { justify-items: start; gap: 4px; margin-bottom: 28px; } .head h2 { text-decoration: underline; text-decoration-color: #e2654a; text-decoration-thickness: 5px; text-underline-offset: 9px; text-decoration-skip-ink: none; }
.kicker { font: 700 21px var(--title); }
.figures { gap: 26px; } .figures > div { padding: 20px; background: #fff; text-align: center; rotate: -1.6deg; box-shadow: 1px 4px 8px #4b382433; } .figures > div:nth-child(even) { rotate: 1.8deg; background: #fff6d8; }
.cards { gap: 30px; } .cards > div { position: relative; padding: 42px 28px 30px; background: #ffe88f; box-shadow: 2px 6px 10px #4b382433; rotate: -1.3deg; } .cards > div:nth-child(2) { background: #ffd0c4; rotate: 1.2deg; } .cards > div:nth-child(3) { background: #cde8e2; rotate: -.6deg; } .cards > div::before, .story::before, .course::before, .info::before, .ask::before { content: ""; position: absolute; top: -14px; left: 50%; width: 112px; height: 28px; margin-left: -56px; background: repeating-linear-gradient(90deg, #ffffff66 0 5px, transparent 5px 16px), #6fb3b8d9; rotate: -3deg; }
.story, .course, .info, .ask { position: relative; max-width: 1080px; margin: 44px auto; padding: 56px 60px; background: #fffdf7; box-shadow: 2px 7px 14px #4b38242e; } .course { background: repeating-linear-gradient(#fffdf7 0 39px, #d5e3ea 39px 40px); } .info::before { background-color: #f3b93fd9; } .ask::before { background-color: #e2654ad9; }
.photo { min-height: 330px; padding: 0; border: 14px solid #fff; border-bottom-width: 46px; box-shadow: 1px 5px 12px #4b38244d; color: #fff; rotate: 2deg; align-items: end; }
.gallery { gap: 34px; } .gallery > div { padding: 14px 14px 24px; background: #fff; box-shadow: 1px 5px 12px #4b382440; rotate: -2deg; } .gallery > div:nth-child(2) { rotate: 1.4deg; translate: 0 18px; } .gallery > div:nth-child(3) { rotate: -.8deg; } .gallery .photo { min-height: 230px; border: 0; box-shadow: none; rotate: none; } .gallery > div:nth-child(2) .photo { background: linear-gradient(#f9d8c2 0 70%, #e2a988 70%); color: #7a3e25; } .gallery > div:nth-child(3) .photo { background: linear-gradient(#cdd6f0 0 74%, #8b6a4e 74%); }
.steps b, th { font: 700 25px/1.3 var(--title); } .steps li { grid-template-columns: 190px 1fr; padding: 18px 0; border-top: 2px dashed var(--line); } summary { font: 700 26px/1.3 var(--title); } th, td, details { border-top: 2px dashed var(--line); }
.quote blockquote { font-size: clamp(36px, 5vw, 58px); line-height: 1.25; } .call { margin-top: 40px; } .call .go { background: #f3b93f; border-color: #f3b93f; color: #33291d; } footer { background: var(--deep); color: #d5e9ea; padding-top: 0; }
section:not(.call) + footer { margin-top: 40px; padding-top: 30px; }`,
  narrow: `
.cover { grid-template-columns: 1fr; grid-template-rows: none; } section.cover { padding-block: 24px 0; } .cover .art { grid-area: 6 / 1 / 7 / 2; height: 330px !important; margin-top: 20px; }
.story, .course, .info, .ask { margin: 34px 16px; padding: 44px 24px; } .steps li { grid-template-columns: 1fr; } .gallery > div:nth-child(2) { translate: none; }`,
  thumb: svgThumb(`${box(0, 0, 160, 90, "#e0c9a4")}${box(12, 22, 52, 9, "#33291d", 'rx="4"')}${box(12, 37, 38, 9, "#33291d", 'rx="4"')}${box(12, 56, 28, 10, "#0f6469", 'rx="4"')}<g transform="translate(98 40) rotate(-9)">${box(-21, -25, 42, 50, "#fff")}${box(-17, -21, 34, 34, "#a9d8e6")}<path d="M-17 4q16-12 34 0v9h-34z" fill="#4c8a55"/>${box(-13, -30, 26, 8, "#f3b93f")}</g><g transform="translate(131 50) rotate(8)">${box(-21, -25, 42, 50, "#fff")}${box(-17, -21, 34, 34, "#f9d8c2")}<circle cx="0" cy="-4" r="9" fill="#c8553d"/>${box(-13, -30, 26, 8, "#e2654a")}</g>`),
};
