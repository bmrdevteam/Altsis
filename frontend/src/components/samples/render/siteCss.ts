import type { TFace } from "../faces/face";
import type { TLook } from "../looks";

/** 어느 스타일에나 같은 뼈대 */
const BASE = `
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.75 var(--text); word-break: keep-all; overflow-wrap: anywhere; }
section, .bar, footer { padding-inline: max(24px, calc((100% - 1080px) / 2)); }
section { padding-block: 88px; }
h1, h2, h3 { margin: 0; font-family: var(--title); font-weight: var(--weight); line-height: 1.25; }
h1 { font-size: clamp(38px, 6vw, 68px); letter-spacing: -.02em; }
h2 { font-size: clamp(27px, 3.4vw, 38px); letter-spacing: -.01em; }
h3 { font-size: 21px; font-weight: 700; }
p { margin: 0; }
a { color: var(--site); }
img { max-width: 100%; height: auto; }
.bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 32px; padding-block: 18px; background: var(--paper); }
.bar strong { font: 700 18px var(--title); }
.bar nav { display: flex; flex-wrap: wrap; gap: 6px 24px; }
.bar nav a { color: var(--ink); font-size: 15px; font-weight: 600; text-decoration: none; }
.bar nav a:hover { color: var(--site); }
.cover { position: relative; overflow: hidden; display: grid; align-content: center; min-height: 600px; background: var(--deep); color: var(--on); }
.cover > * { position: relative; }
.cover .art { position: absolute; inset: 0; width: 100%; height: 100%; }
.cover h1 { max-width: 13em; margin: 14px 0 20px; }
.cover .lead { max-width: 30em; font-size: 19px; }
.kicker { color: var(--site); font-size: 15px; font-weight: 700; }
.cover .kicker { color: var(--spark); }
.head { display: grid; gap: 10px; margin-bottom: 40px; }
.buttons { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
.go, .more { display: inline-block; padding: 13px 26px; border: 2px solid var(--site); border-radius: var(--round); background: var(--site); color: #fff; font: 700 16px/1.4 var(--text); text-decoration: none; cursor: pointer; }
.more { background: transparent; border-color: currentColor; color: inherit; }
.go:hover, .more:hover { filter: brightness(1.12); }
.go:focus-visible, .more:focus-visible, a:focus-visible { outline: 3px solid var(--spark); outline-offset: 3px; }
.figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 20px; }
.cards, .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 20px; }
.figures strong { display: block; color: var(--site); font: var(--weight) clamp(34px, 5vw, 58px)/1.1 var(--title); }
.figures span { color: var(--dim); }
.cards > div { padding: 30px 28px; border-radius: var(--corner); background: var(--soft); }
.cards p, .story p:not(.kicker), .steps p, .gallery p, details p { color: var(--dim); }
.cards h3 { margin-bottom: 10px; }
.story { display: grid; grid-template-columns: 1fr 1fr; align-items: center; gap: 56px; }
.story .head { margin-bottom: 22px; }
.story p + p { margin-top: 14px; }
.flip .photo { order: -1; }
.photo { display: grid; place-items: center; min-height: 340px; border-radius: var(--corner); background: var(--photo); color: var(--site); font-size: 15px; font-weight: 700; }
.gallery .photo { min-height: 220px; margin-bottom: 16px; }
.gallery h3 { margin-bottom: 4px; }
.steps { display: grid; margin: 0; padding: 0; list-style: none; }
.steps li { display: grid; grid-template-columns: 170px 1fr; gap: 24px; padding: 24px 0; border-top: 1px solid var(--line); }
.steps b { color: var(--site); font: 700 19px/1.5 var(--title); }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 18px 12px; border-top: 1px solid var(--line); text-align: left; vertical-align: top; }
th { width: 170px; color: var(--site); }
details { padding: 20px 0; border-top: 1px solid var(--line); }
summary { font-size: 19px; font-weight: 700; cursor: pointer; }
details p { padding-top: 10px; }
.quote { text-align: center; }
.quote blockquote { max-width: 22em; margin: 0 auto 18px; font: var(--weight) clamp(25px, 3.6vw, 38px)/1.5 var(--title); }
.quote p { color: var(--dim); }
.call { background: var(--deep); color: var(--on); text-align: center; }
.call p { margin-top: 12px; }
.call .buttons { justify-content: center; }
footer { padding-block: 36px; color: var(--dim); font-size: 15px; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
`;

/** 좁은 화면. 스타일의 짜임보다 뒤에 온다 */
const NARROW = `
@media (max-width: 760px) {
  section { padding-block: 56px; }
  section.cover { min-height: 0; padding-block: 56px 0; }
  .figures { gap: 14px; } .figures > div { padding: 16px 6px; border: 0; }
  .cover .art { position: static; width: calc(100% + 48px); height: 230px !important; margin: 36px -24px 0; order: 9; }
  .story { grid-template-columns: 1fr; gap: 28px; }
  .flip .photo { order: 0; }
  .photo { min-height: 220px; }
  .steps li { grid-template-columns: 1fr; gap: 4px; }
  th { width: 110px; }
}`;

/** 스타일마다 다른 짜임 */
const FRAMES: Record<TLook["frame"], string> = {
  block: `
.cover .lead { color: var(--ondim); }
.cover h1, .cover .lead { max-width: 11em; } .cover .lead { max-width: 26em; }
.cover { align-content: start; padding-top: 104px; min-height: 740px; }
.cover .go { background: #fff; border-color: #fff; color: var(--deep); }
.cards > div { border-top: 4px solid var(--site); }
section:nth-of-type(odd):not(.cover, .call) { background: var(--soft); } section:nth-of-type(odd) .cards > div { background: #fff; }
.call .go { background: #fff; border-color: #fff; color: var(--deep); }`,
  band: `
body::before { content: ""; display: block; height: 18px; background: linear-gradient(var(--a) 0 8px, var(--c) 8px 13px, var(--b) 13px); }
.cover { background: var(--paper); color: var(--ink); justify-items: center; text-align: center; padding-bottom: 190px; }
.cover h1 { color: var(--deep); } .cover .art { top: auto; height: 100%; } .cover .art rect { display: none; }
.head { justify-items: center; text-align: center; }
.head::after { content: ""; width: 66px; height: 6px; margin-top: 8px; background: linear-gradient(90deg, var(--a) 0 33.4%, var(--b) 33.4% 66.7%, var(--c) 66.7%); }
.story .head { justify-items: start; text-align: left; }
.kicker { color: var(--b); }
.cards > div { border-top: 6px solid var(--a); } .cards > div:nth-child(2) { border-color: var(--b); } .cards > div:nth-child(3) { border-color: var(--c); }
.figures { text-align: center; } .figures > div:nth-child(even) strong { color: var(--b); }
.call { border-block: 10px solid var(--c); }
.call .go { background: var(--c); border-color: var(--c); color: #2b2008; }`,
  air: `
.cover { background: var(--cover); color: var(--ink); min-height: 680px; }
.cover .lead { color: var(--dim); } .cover .kicker { color: var(--site); } .cover h1 { max-width: 10em; }
section { padding-block: 120px; }
.head::before { content: ""; width: 56px; height: 3px; margin-bottom: 14px; background: var(--site); }
.figures > div { padding-left: 24px; border-left: 1px solid var(--line); }
.cards { gap: 0; border-block: 1px solid var(--line); } .cards > div { background: none; border-left: 1px solid var(--line); } .cards > div:first-child { border-left: 0; }
.call { background: var(--cover); color: var(--ink); }
@media (max-width: 760px) { section { padding-block: 72px; } .cards > div { border-left: 0; border-top: 1px solid var(--line); padding-inline: 0; } .cards > div:first-child { border-top: 0; } }`,
  round: `
.bar { background: var(--deep); }
.cover { min-height: 640px; } .cover .lead { color: var(--ondim); }
.kicker { justify-self: start; padding: 5px 16px; border-radius: 99px; background: var(--site); color: #fff; } .cover .kicker { color: #fff; }
.cards > div:nth-child(3n + 1) { background: #ffe6da; } .cards > div:nth-child(3n + 2) { background: #fff1d1; } .cards > div:nth-child(3n) { background: #dff1ec; }
.figures > div { padding: 30px; border-radius: var(--corner); background: var(--soft); text-align: center; }
.figures > div:nth-child(even) strong { color: var(--d); }
.steps li, details { margin-bottom: 12px; padding: 22px 28px; border: 0; border-radius: var(--corner); background: var(--soft); }
.call { margin: 0 max(16px, calc((100% - 1180px) / 2)) 48px; border-radius: 40px; }`,
  grid: `
.bar { border-bottom: 6px solid var(--ink); }
.cover { background: var(--paper); color: var(--ink); align-content: end; min-height: 660px; border-bottom: 3px solid var(--ink); }
.cover h1 { font-size: clamp(46px, 8.4vw, 104px); line-height: 1.02; max-width: 9em; } .cover .art rect { display: none; } .cover .kicker { color: var(--ink); }
section:not(.cover, .call, .quote, .story) { display: grid; grid-template-columns: 270px 1fr; gap: 24px 48px; }
section:not(.cover, .call, .quote, .story):not(:has(> .head)) { grid-template-columns: 1fr; }
section { padding-block: 72px; border-bottom: 3px solid var(--ink); }
.head { align-content: start; margin: 0; } .head h2 { font-size: 34px; }
.cards { gap: 0; border-top: 3px solid var(--ink); } .cards > div { padding: 24px 20px 40px 0; background: none; border-bottom: 1px solid var(--ink); }
.figures strong { font-size: clamp(38px, 8vw, 96px); letter-spacing: -.04em; }
.steps li:first-child, tr:first-child > *, details:first-child { border-top-width: 3px; }
.call { background: var(--site); color: #fff; text-align: left; } .call h2 { font-size: clamp(36px, 6vw, 68px); } .call .buttons { justify-content: flex-start; }
.call .go { background: var(--ink); border-color: var(--ink); }
.quote { text-align: left; } .quote blockquote { margin-inline: 0; font-size: clamp(30px, 5vw, 56px); line-height: 1.3; }
@media (max-width: 760px) { section:not(.cover, .call, .quote, .story) { grid-template-columns: 1fr; } }`,
  rule: `
body { border: 6px double var(--ink); }
.bar { border-bottom: 1px solid var(--ink); }
.cover { align-content: start; padding-top: 96px; min-height: 740px; background: var(--paper); color: var(--ink); } .cover .lead { color: var(--dim); }
.head { justify-items: center; text-align: center; } .head::after { content: ""; width: 80px; border-top: 1px solid var(--ink); margin-top: 8px; }
.story .head { justify-items: start; text-align: left; }
.cards > div { background: none; border: 1px solid var(--line); }
.figures { text-align: center; }
section + section:not(.call) { border-top: 1px solid var(--line); }
.call .go { background: #fff; border-color: #fff; color: var(--ink); }
.photo { filter: grayscale(1); }`,
};

export const siteCss = (look: TLook): string => {
  const [a, b, c, d] = look.art;
  const values = {
    deep: look.deep, cover: look.cover, on: look.on, ondim: look.onDim, paper: look.paper, soft: look.soft, line: look.line, ink: look.ink, dim: look.dim, spark: look.spark,
    a, b, c, d,
    title: look.serif ? '"Noto Serif KR", serif' : 'Pretendard, "Noto Sans KR", system-ui, sans-serif',
    text: 'Pretendard, "Noto Sans KR", system-ui, sans-serif',
    weight: look.frame === "air" ? "400" : look.frame === "grid" ? "900" : "700",
    corner: look.frame === "round" ? "28px" : look.frame === "block" ? "6px" : "0",
    round: look.frame === "round" ? "99px" : look.frame === "block" ? "6px" : "0",
    photo: `linear-gradient(135deg, color-mix(in srgb, ${look.main} 10%, #fff), color-mix(in srgb, ${look.spark} 34%, #fff))`,
  };
  const lines = Object.entries(values).map(([name, value]) => `--${name}: ${value};`).join(" ");
  // --site는 홈페이지 편집기의 「대표 색」이 고치는 값이다
  return `:root { --site: ${look.main}; ${lines} }${BASE}${FRAMES[look.frame]}${NARROW}`;
};

/** 홈페이지에만 있는 스타일(faces/). 같은 뼈대에 짜임을 통째로 얹는다 */
export const faceCss = ({ main, colors, title, text, weight, corner, round, css, narrow }: TFace): string => {
  const lines = Object.entries({ ...colors, title, text, weight, corner, round }).map(([name, value]) => `--${name}: ${value};`).join(" ");
  return `:root { --site: ${main}; ${lines} }${BASE}${css}${NARROW}
@media (max-width: 760px) {${narrow}
}`;
};
