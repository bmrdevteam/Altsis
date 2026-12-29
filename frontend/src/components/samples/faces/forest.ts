import { box, svgArt, svgThumb, svgUrl, TFace } from "./face";

const pine = (x: number, y: number, s: number, fill: string) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-120L30-70H16L42-30H22L52 14H6V34H-6V14H-52L-22-30H-42L-16-70H-30z" fill="${fill}"/>`;
const row = (points: [number, number, number][], fill: string) => points.map(([x, y, s]) => pine(x, y, s, fill)).join("");
const scene = `<circle cx="1010" cy="170" r="84" fill="#f6bd4b"/>
<path d="M0 330L190 190 330 290 520 130 760 320 930 220 1280 360V560H0z" fill="#b5d8c9"/><path d="M520 130l58 46-30 6-24 22-26-20-34 2z" fill="#f4fbf6"/>
<path d="M0 400C200 330 420 380 640 396S1080 340 1280 384V560H0z" fill="#7fb594"/>${row([[70, 392, 0.7], [128, 384, 0.9], [330, 380, 0.75], [900, 386, 0.8], [960, 380, 1], [1160, 370, 0.8]], "#4d8a6c")}
<path d="M0 470C260 400 460 470 700 462S1100 430 1280 462V560H0z" fill="#3c7355"/>${row([[40, 478, 1.5], [150, 474, 1.15], [1080, 466, 1.3], [1190, 474, 1.75], [1260, 470, 1.2]], "#1f4f3b")}
<path d="M600 560C640 520 760 520 720 486S610 474 640 462" fill="none" stroke="#f3e2ae" stroke-width="22" stroke-linecap="round"/>`;
const trail = svgUrl(120, 480, "<path d='M60 0C120 80 120 160 60 240S0 400 60 480' fill='none' stroke='#d9b65c' stroke-width='7' stroke-dasharray='2 20' stroke-linecap='round'/>");
const ridge = svgUrl(640, 150, `<path d='M0 104C120 60 240 96 350 100S560 70 640 104V150H0z' fill='#1f4f3b'/>${row([[60, 96, 0.62], [104, 88, 0.8], [250, 98, 0.6], [410, 104, 0.8], [452, 100, 0.55], [590, 92, 0.7]], "#1f4f3b").replace(/"/g, "'")}`);

/** 숲길: 첫머리의 숲에서 오솔길이 내려오고, 구역이 길 양쪽의 팻말처럼 번갈아 놓인다 */
export const forest: TFace<"forest"> = {
  id: "forest",
  main: "#2c6b4c",
  colors: { paper: "#f1f7ec", soft: "#f1f7ec", line: "#c4d8bf", ink: "#1f3529", dim: "#4c6455", deep: "#1f4f3b", on: "#ffffff", spark: "#f6bd4b", photo: "linear-gradient(#cfe8e0 0 46%, #7fb594 46% 68%, #3c7355 68%)" },
  fonts: "IBM+Plex+Sans+KR:wght@400;600;700",
  title: '"IBM Plex Sans KR", sans-serif',
  text: '"IBM Plex Sans KR", sans-serif',
  weight: 700,
  corner: "18px",
  round: "99px",
  art: svgArt(1280, 560, scene, "xMidYMax slice"),
  css: `
.bar { background: #dff1ee; }
.cover { align-content: start; justify-items: center; min-height: 800px; padding-top: 64px; background: linear-gradient(#dff1ee, #edf7ec); color: var(--ink); text-align: center; }
.cover .art { top: auto; bottom: -1px; height: 480px; } .cover h1 { font-size: clamp(38px, 5.6vw, 66px); } .cover .kicker { color: var(--site); } .cover .buttons { justify-content: center; }
.cover .more { background: #f1f7ec; }
body { background: ${trail} center 760px / 120px 480px repeat-y, #f1f7ec; }
section:not(.cover, .call, .quote, .numbers) { width: min(720px, 64%); margin: 0 auto 44px max(24px, calc(50% - 600px)); padding: 46px 48px; border-radius: 26px; background: #fff; box-shadow: 0 5px 0 #c4d8bf; }
section:not(.cover, .call, .quote, .numbers):nth-of-type(odd) { margin: 0 max(24px, calc(50% - 600px)) 44px auto; }
.cover + section { margin-top: 56px !important; }
.numbers { margin-bottom: 44px; padding-block: 36px; background: #f6bd4b; } .figures { text-align: center; } .figures strong { color: var(--ink); } .figures span { color: var(--ink); }
.head { margin-bottom: 26px; } .cards { grid-template-columns: 1fr; gap: 12px; } .cards > div { padding: 20px 24px; border-left: 8px solid var(--spark); } .cards > div:nth-child(2) { border-color: #7fb594; } .cards > div:nth-child(3) { border-color: #e58a5b; } .cards h3 { margin-bottom: 4px; }
.story { grid-template-columns: 1fr; gap: 26px; } .story .photo { order: -1; min-height: 260px; } .photo { color: #fff; align-items: end; padding-bottom: 14px; }
.gallery { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); } .gallery .photo { min-height: 170px; }
.steps li { position: relative; grid-template-columns: 132px 1fr; padding: 0 0 26px 34px; border: 0; } .steps li::before { content: ""; position: absolute; left: 0; top: 7px; width: 14px; height: 14px; border: 4px solid var(--site); border-radius: 50%; background: #fff; box-sizing: content-box; } .steps li:not(:last-child)::after { content: ""; position: absolute; left: 9px; top: 32px; bottom: -4px; border-left: 4px dotted #d9b65c; }
.quote { margin-bottom: 44px; background: #dff1ee; } th { width: 120px; }
.call { padding-bottom: 190px; background: ${ridge} left bottom / 640px 150px repeat-x, #7fb594; color: #12281d; } .call .go { background: #1f4f3b; border-color: #1f4f3b; }
footer { background: #1f4f3b; color: #d5e8d8; }
section:not(.call) + footer { padding-top: 60px; }`,
  narrow: `
body { background-size: 120px 480px; } section:not(.cover, .call, .quote, .numbers), section:not(.cover, .call, .quote, .numbers):nth-of-type(odd) { width: auto; margin: 0 14px 28px; padding: 32px 24px; }
.cover + section { margin-top: 28px !important; } section.call { padding-bottom: 180px; } .steps li { grid-template-columns: 1fr; }`,
  thumb: svgThumb(`${box(0, 0, 160, 90, "#dff1ee")}<circle cx="128" cy="22" r="11" fill="#f6bd4b"/>${box(50, 13, 60, 6, "#1f3529")}${box(60, 24, 40, 6, "#1f3529")}<path d="M0 56l30-18 22 14 26-22 34 26 48-14v48H0z" fill="#b5d8c9"/><path d="M0 64q50-14 90-2t70-6v34H0z" fill="#7fb594"/><path d="M0 76q50-12 90-3t70-5v22H0z" fill="#3c7355"/>${row([[14, 78, 0.24], [30, 78, 0.18], [132, 76, 0.2], [148, 78, 0.28]], "#1f4f3b")}`),
};
