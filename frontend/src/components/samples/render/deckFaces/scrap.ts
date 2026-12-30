/** 스크랩북: 갈색 종이에 흰 종이와 즉석 사진, 쪽지를 테이프로 붙였다 */
import { styleOf, twoDigits } from "../deckKit";
import { pen, sheet } from "../deckPen";
import { TPart, words } from "../deckShapes";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

const SHADE = "#c6ac83";
const TILT = [-1, 0.9, -0.7, 1.1];
type TAt = { x: number; y: number; scale?: number; turn?: number };

/** 갈색 종이의 티끌 */
const grain = (w: number) =>
  pen(
    [[60, 40], [210, 696], [420, 22], [640, 700], [860, 30], [1010, 690], [1200, 60], [1240, 400], [26, 330], [34, 610], [1252, 640], [760, 18], [330, 704]]
      .filter(([x]) => x < w)
      .map(([x, y], i) => `O${x} ${y} ${2 + (i % 3)}`)
      .join(""),
    { fill: "#b99a6c" },
  );
/** 반투명해 보이게 줄을 넣은 테이프 */
const tape = (fill: string, at: TAt): TPart[] => [
  pen(sheet(116, 30), { fill }, at),
  pen("M-46 -15V15M-30 -15V15M-14 -15V15M2 -15V15M18 -15V15M34 -15V15M50 -15V15", { line: "#ffffff", width: 2 }, at),
];
const shot = (at: TAt, inside: [d: string, fill: string][]): TPart[] => [
  pen(sheet(248, 290), { fill: SHADE }, { ...at, x: at.x + 6, y: at.y + 8 }),
  pen(sheet(248, 290), { fill: "#ffffff" }, at),
  ...inside.map(([d, fill]) => pen(d, { fill }, at)),
];
const hill: [string, string][] = [
  ["R-108 -128 216 206", "#a9d8e6"],
  ["O52 -76 24", "#fff3c4"],
  ["M-108 2Q-48 -48 8 -6Q60 26 108 -20V78H-108Z", "#7cb06b"],
  ["M-108 40Q-38 6 22 34Q70 52 108 26V78H-108Z", "#4c8a55"],
];
const plant: [string, string][] = [
  ["R-108 -128 216 206", "#f9d8c2"],
  ["M0 0C-38 -32 -36 -76 -4 -94C8 -60 6 -32 0 0ZM2 0C38 -22 62 -52 54 -84C20 -74 2 -42 2 0Z", "#3f7d58"],
  ["M-32 -2H32L23 52H-23Z", "#c8553d"],
];

export const scrap: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    return {
      background: look.paper,
      elements: [
        grain(1280),
        pen(sheet(720, 520), { fill: SHADE }, { x: 436, y: 374, turn: -1.2 }),
        pen(sheet(720, 520), { fill: look.soft }, { x: 428, y: 364, turn: -1.2 }),
        ...tape(look.art[3], { x: 420, y: 100, turn: -3 }),
        ...shot({ x: 942, y: 252, turn: -7 }, hill),
        ...shot({ x: 1088, y: 470, turn: 6 }, plant),
        ...tape("#6fb3b8", { x: 920, y: 108, turn: 6 }),
        ...tape(look.spark, { x: 1104, y: 328, turn: -6 }),
        words(kicker, 118, 142, 620, 44, type.title(21, look.main, { valign: "middle" })),
        words(title, 118, 196, 630, 214, type.title(52, look.ink, { valign: "middle", spacing: 114 })),
        pen("M120 428H420", { line: look.spark, width: 6 }),
        words(sub, 118, 448, 620, 60, type.text(21, look.ink, { valign: "middle" })),
        words(foot, 118, 528, 620, 40, type.text(18, look.dim, { valign: "middle" })),
      ],
    };
  },
  // 짙은 쪽에 모서리를 끼워 넣은 종이 한 장
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    return {
      background: look.deep,
      elements: [
        pen(sheet(w - 180, 520), { fill: "#0a4a4e" }, { x: w / 2 + 8, y: 372 }),
        pen(sheet(w - 180, 520), { fill: look.soft }, { x: w / 2, y: 360 }),
        pen(sheet(w - 220, 480), { line: look.line, width: 3, dash: "dash" }, { x: w / 2, y: 360 }),
        pen(`M76 86H176L76 186ZM${w - 76} 86V186L${w - 176} 86ZM76 634V534L176 634ZM${w - 76} 634H${w - 176}L${w - 76} 534Z`, { fill: look.paper }),
        ...tape(look.spark, { x: w / 2, y: 100, turn: -3 }),
        words(kicker, 180, 146, w - 360, 44, type.title(21, look.main, { align: "center", valign: "middle" })),
        words(title, 150, 200, w - 300, 224, type.title(saidSize(title, 49), look.ink, { align: "center", valign: "middle", spacing: 122 })),
        words(text, 190, 446, w - 380, 110, type.text(21, look.dim, { align: "center" })),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      grain(w),
      pen(sheet(w - 64, 660), { fill: SHADE }, { x: w / 2 + 6, y: 368 }),
      pen(sheet(w - 64, 660), { fill: look.soft }, { x: w / 2, y: 360 }),
      ...tape(look.spark, { x: 92, y: 44, turn: -30 }),
      ...tape("#6fb3b8", { x: w - 92, y: 44, turn: 30 }),
      words(title, 72, 62, w - 250, 64, styleOf(look).title(34, look.ink, { valign: "middle" })),
      pen("M74 134H270", { line: look.spark, width: 6 }),
      pageNumber(look, twoDigits(page), w - 146, 82, look.main),
    ],
    area: { x: 72, y: 176, w: w - 144, h: 476 },
  }),
  // 색종이를 댄 즉석 사진. 수를 크게 보일 때는 색종이 한 장이다
  card: (look, { x, y, w, h }, at, use) => {
    const spot = { x: x + w / 2, y: y + h / 2 + 4, turn: TILT[at % 4] };
    const [wide, tall] = [w - 4, h - 20];
    const color = look.art[at % 3];
    return {
      parts: [
        pen(sheet(wide, tall), { fill: "#e0d6c0" }, { ...spot, x: spot.x + 5, y: spot.y + 7 }),
        pen(sheet(wide, tall), { fill: use === "figures" ? color : "#ffffff", line: look.line, width: 2 }, spot),
        ...(use === "figures" ? [] : [pen(`R${14 - wide / 2} ${14 - tall / 2} ${wide - 28} 74`, { fill: color }, spot)]),
        ...tape(at % 2 ? look.art[3] : "#6fb3b8", { x: spot.x + 20, y: y + 10, turn: at % 2 ? 4 : -4 }),
      ],
      ink: look.ink,
      dim: use === "figures" ? look.ink : look.dim,
      accent: look.main,
    };
  },
  badge: (look, spot, at) => [pen("O0 0 25", { fill: look.main }, { x: spot[0], y: spot[1] }), digit(look, spot, at, look.on)],
  row: (look, { x, y, w }, at) => (at ? [pen(`M${x} ${y}H${x + w}`, { line: look.line, width: 3, dash: "dash" })] : []),
  trail: (look, spots) => [pen(`M${spots.map((spot) => spot.join(" ")).join("L")}`, { line: look.art[3], width: 10 })],
  dip: (at) => (at % 2) * 40,
  head: (look) => ({ fill: look.main, color: look.on }),
  under: () => [],
};
