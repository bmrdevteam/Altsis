/**
 * 웹앱의 스타일. 문서·발표와 함께 쓰는 여섯(looks.ts)에 웹앱에만 있는 넷을 더했다.
 * 웹앱은 표지가 없고 단추·판·칸으로 되어 있어, 색 말고도 머리 줄·바탕·단추·판의 모양을 스타일마다 따로 적는다.
 */
import { LOOK_IDS, LOOKS, TLook, TLookId } from "./looks";

export const SKIN_IDS = [...LOOK_IDS, "night", "arcade", "note", "jelly"] as const;
export type TSkinId = (typeof SKIN_IDS)[number];

/** 색 면과 그 위의 글자 */
type TTone = readonly [fill: string, text: string];

export type TSkin = {
  id: TSkinId;
  /** 화면 바탕, 판, 옅은 면, 줄 */
  bg: string;
  paper: string;
  soft: string;
  line: string;
  ink: string;
  dim: string;
  /** 단추의 색과 그 위의 글자 */
  main: string;
  onMain: string;
  /** 나란히 놓는 것을 가르는 색 넷 */
  tones: readonly [TTone, TTone, TTone, TTone];
  /** 제목 글꼴과 본문 글꼴, 불러올 구글 글꼴 */
  title: string;
  text: string;
  fonts: string;
  weight: number;
  corner: string;
  /** 판의 테두리와 그림자 */
  edge: string;
  drop: string;
  css: string;
};

const SANS = 'Pretendard, "Noto Sans KR", system-ui, sans-serif';
const SERIF = '"Noto Serif KR", serif';
const SANS_FONT = "Noto+Sans+KR:wght@400;700;900";
const SERIF_FONT = "Noto+Serif+KR:wght@400;700";

type TOwn = Pick<TSkin, "bg" | "tones" | "corner" | "edge" | "drop" | "css"> & Partial<TSkin>;
const ofLook = (id: TLookId, own: TOwn): TSkin => {
  const { paper, soft, line, ink, dim, main, serif }: TLook = LOOKS[id];
  return {
    id, paper, soft, line, ink, dim, main, onMain: "#ffffff",
    title: serif ? SERIF : SANS, text: SANS, fonts: serif ? `${SANS_FONT}&family=${SERIF_FONT}` : SANS_FONT, weight: 700,
    ...own,
  };
};

const LIST: readonly TSkin[] = [
  ofLook("indigo", {
    bg: "#e6edf7", corner: "8px", edge: "0 solid transparent", drop: "0 1px 0 #c3d1e5",
    tones: [["#14305c", "#ffffff"], ["#5b9be6", "#0b1f3d"], ["#1f4e93", "#ffffff"], ["#b9d3f3", "#14305c"]],
    css: `
.top { background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 80' preserveAspectRatio='none'%3E%3Cpath fill='%231f4e93' d='M0 80C90 70 130 30 210 38S330 74 400 48 520 4 600 20V80z'/%3E%3Cpath fill='%23275aa3' d='M180 80C260 78 310 56 380 62S500 40 600 50V80z'/%3E%3C/svg%3E") right / min(600px, 62%) 100% no-repeat #14305c; color: #fff; }
.top .dim { color: #dbe7f7; }
.tile { border-top: 4px solid #1f4e93; }`,
  }),
  ofLook("dancheong", {
    bg: "#f4f1e8", corner: "0px", edge: "1px solid #c9c3b0", drop: "none",
    tones: [["#1f6353", "#ffffff"], ["#a63d2f", "#ffffff"], ["#dfa032", "#2b2008"], ["#27477a", "#ffffff"]],
    css: `
body::before { content: ""; flex: none; height: 16px; background: linear-gradient(#1f6353 0 7px, #dfa032 7px 11px, #a63d2f 11px); }
.top { justify-content: center; border-bottom: 1px solid #c9c3b0; background: #fff; }
.top h1 { color: #1f6353; font-size: 24px; }
.tile { border-top: 6px solid #1f6353; } .tile:nth-of-type(3n + 2) { border-top-color: #a63d2f; } .tile:nth-of-type(3n) { border-top-color: #dfa032; }`,
  }),
  ofLook("porcelain", {
    bg: "#edf0f5", corner: "2px", edge: "0 solid transparent", drop: "none", weight: 400,
    tones: [["#2f4f96", "#ffffff"], ["#c3cee2", "#222b38"], ["#8fa6d4", "#141f3a"], ["#55688f", "#ffffff"]],
    css: `
.top { padding-block: 26px; } .top h1 { font-size: 27px; }
.btn { font-weight: 400; } .btn.sub { border-width: 1px; }`,
  }),
  ofLook("apricot", {
    bg: "#ffe3d3", corner: "26px", edge: "0 solid transparent", drop: "none", line: "#eec3ad",
    tones: [["#ff8a66", "#3b2340"], ["#ffc24d", "#3b2340"], ["#7fc3b1", "#1f2f3a"], ["#6a4376", "#ffffff"]],
    css: `
body { background: radial-gradient(circle at 100% 0, #ffc24d 0 130px, transparent 131px), radial-gradient(circle at 0 100%, #7fc3b1 0 170px, transparent 171px), var(--bg); }
.btn, .chip, .field { border-radius: 99px; }
textarea.field { border-radius: 20px; }`,
  }),
  ofLook("grid", {
    bg: "#ffffff", corner: "0px", edge: "3px solid #111", drop: "none", weight: 900,
    tones: [["#d9331a", "#ffffff"], ["#111111", "#ffffff"], ["#c9c9c4", "#111111"], ["#ffffff", "#111111"]],
    css: `
body { background: linear-gradient(#e9e9e5 1px, transparent 1px) 0 0 / 40px 40px, linear-gradient(90deg, #e9e9e5 1px, transparent 1px) 0 0 / 40px 40px, #fff; }
.top { border-bottom: 6px solid #111; background: #fff; } .top h1 { font-size: 30px; letter-spacing: -.03em; }
.c4 { border: 3px solid #111; }
.btn { border-width: 3px; }`,
  }),
  ofLook("ink", {
    bg: "#ffffff", corner: "0px", edge: "1px solid #1a1a1a", drop: "none",
    tones: [["#1a1a1a", "#ffffff"], ["#c4c4c4", "#1a1a1a"], ["#5c5c5c", "#ffffff"], ["#ececec", "#1a1a1a"]],
    css: `
body { border: 6px double #1a1a1a; }
.top { justify-content: center; margin: 0 24px; border-bottom: 1px solid #1a1a1a; }
.top h1 { font-size: 24px; }
.c2, .c4 { outline: 1px solid #1a1a1a; outline-offset: -1px; }`,
  }),
  {
    id: "night", bg: "#16142f", paper: "#24214a", soft: "#322e60", line: "#5a5394", ink: "#f6f2ff", dim: "#bdb6e0",
    main: "#ffd166", onMain: "#2a1f00", corner: "18px", edge: "1px solid #3b3670", drop: "none", weight: 700,
    title: '"IBM Plex Sans KR", sans-serif', text: '"IBM Plex Sans KR", sans-serif', fonts: "IBM+Plex+Sans+KR:wght@400;700",
    tones: [["#ffd166", "#2a1f00"], ["#8fd3c8", "#0b2d28"], ["#f5a3bd", "#431426"], ["#9aabff", "#10174a"]],
    css: `
:root { color-scheme: dark; }
body { background: radial-gradient(circle at calc(100% - 84px) 58px, #ffe7ad 0 30px, #ffe7ad22 31px 54px, transparent 55px), radial-gradient(1.5px 1.5px at 40px 60px, #fff, transparent), radial-gradient(1px 1px at 150px 190px, #cfc7ff, transparent), radial-gradient(1.5px 1.5px at 260px 110px, #ffe7ad, transparent), radial-gradient(1px 1px at 330px 260px, #fff, transparent), #16142f; background-size: 100% 100%, 370px 310px, 370px 310px, 370px 310px, 370px 310px, auto; background-repeat: no-repeat, repeat, repeat, repeat, repeat, no-repeat; }
.top { padding-right: 180px; }
@media (max-width: 720px) { .top { padding-right: 96px; } body { background-position: 44px -26px, 0 0, 0 0, 0 0, 0 0, 0 0; } }`,
  },
  {
    id: "arcade", bg: "#ffe14d", paper: "#ffffff", soft: "#fff5c2", line: "#141414", ink: "#141414", dim: "#54503f",
    main: "#2b3fe0", onMain: "#ffffff", corner: "10px", edge: "3px solid #141414", drop: "6px 6px 0 #141414", weight: 400,
    title: '"Black Han Sans", sans-serif', text: SANS, fonts: `Black+Han+Sans&family=${SANS_FONT}`,
    tones: [["#ff6d9a", "#141414"], ["#2b3fe0", "#ffffff"], ["#2fcf87", "#141414"], ["#ff9330", "#141414"]],
    css: `
.top { background: #141414; color: #ffe14d; } .top h1 { font-size: 30px; letter-spacing: .01em; } .top .dim { color: #fff; }
.top::after { content: ""; position: absolute; left: 0; right: 0; top: 100%; height: 16px; background: conic-gradient(#141414 25%, #fff 0 50%, #141414 0 75%, #fff 0) 0 0 / 16px 16px; }
main { padding-top: 44px; }
.btn, .chip { border: 3px solid #141414; box-shadow: 3px 3px 0 #141414; } .btn.sub { background: #fff; }
.btn:active, .chip:active { transform: translate(3px, 3px); box-shadow: none; }
[class*=" c"]:is(button) { border: 3px solid #141414; }`,
  },
  {
    id: "note", bg: "#fffdf3", paper: "#fffef9", soft: "#f3f0df", line: "#8d8a7c", ink: "#2c2a26", dim: "#6b675b",
    main: "#2759a5", onMain: "#ffffff", corner: "255px 15px 225px 15px / 15px 225px 15px 255px", edge: "2px solid #4a463c", drop: "none", weight: 700,
    title: '"Gaegu", cursive', text: '"Gowun Dodum", sans-serif', fonts: "Gaegu:wght@400;700&family=Gowun+Dodum",
    tones: [["#ffe88a", "#2c2a26"], ["#ffc6cf", "#2c2a26"], ["#c3ebd2", "#2c2a26"], ["#cbdcff", "#2c2a26"]],
    css: `
body { background: linear-gradient(90deg, transparent 58px, #f0a3a3 58px 60px, transparent 60px), repeating-linear-gradient(#fffdf3 0 35px, #cfe0ee 35px 36px); }
.top h1 { font-size: 34px; text-decoration: underline wavy #ffb52e 3px; text-underline-offset: 9px; }
.title, .btn, .chip { font-size-adjust: none; } .btn, .chip { font-family: "Gaegu", cursive; font-size: 21px; }
.cell { border-radius: 3px; box-shadow: 1px 3px 5px #4a463c33; } .cell:nth-child(3n + 1) { rotate: -1deg; } .cell:nth-child(3n) { rotate: 1.2deg; }
@media (max-width: 720px) { body { background: repeating-linear-gradient(#fffdf3 0 35px, #cfe0ee 35px 36px); } }`,
  },
  {
    id: "jelly", bg: "#e3f6ec", paper: "#ffffff", soft: "#eef8f2", line: "#c5e2d2", ink: "#1c3a2b", dim: "#4f6e5e",
    main: "#1b8549", onMain: "#ffffff", corner: "22px", edge: "2px solid #c5e2d2", drop: "0 6px 0 #c5e2d2", weight: 400,
    title: '"Jua", sans-serif', text: '"Jua", sans-serif', fonts: "Jua",
    tones: [["#ffc629", "#3d2b00"], ["#ff8585", "#3f0d0d"], ["#5cb4ff", "#06264a"], ["#4fd08a", "#07301a"]],
    css: `
.top { margin: 14px 14px 0; border-radius: 22px; background: #fff; box-shadow: 0 5px 0 #c5e2d2; } .top h1 { color: #1b8549; font-size: 25px; }
.btn, .chip, .cell { border: 0; border-radius: 18px; box-shadow: inset 0 -6px 0 #00000026; } .btn { padding-block: 13px 18px; }
.btn.sub, .chip { background: #f6fcf8; box-shadow: inset 0 0 0 2px #c5e2d2, inset 0 -6px 0 #c5e2d2; } .chip[aria-pressed=true] { box-shadow: inset 0 -5px 0 #00000033; }
.btn:active, .cell:active { translate: 0 3px; box-shadow: none; }`,
  },
];

export const SKINS: Readonly<Record<TSkinId, TSkin>> = Object.fromEntries(LIST.map((skin) => [skin.id, skin])) as Record<TSkinId, TSkin>;

/** 고르는 창의 작은 그림: 머리 줄과 판 셋 */
export const skinArt = ({ bg, paper, ink, main, tones, corner, edge }: TSkin): string => {
  const round = corner.includes("/") ? 5 : Math.min(10, parseInt(corner, 10) / 2);
  const line = parseInt(edge, 10) ? `stroke="${edge.split(" ").pop()}" stroke-width="${parseInt(edge, 10)}"` : "";
  const box = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="${fill}" ${line}/>`;
  return `<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="90" fill="${bg}"/><rect x="14" y="11" width="46" height="7" rx="2" fill="${ink}"/><circle cx="141" cy="14" r="6" fill="${main}"/>${box(14, 27, 72, 51, paper)}<circle cx="50" cy="52" r="16" fill="${main}"/>${box(94, 27, 24, 22, tones[0][0])}${box(122, 27, 24, 22, tones[1][0])}${box(94, 56, 24, 22, tones[2][0])}${box(122, 56, 24, 22, tones[3][0])}</svg>`;
};
