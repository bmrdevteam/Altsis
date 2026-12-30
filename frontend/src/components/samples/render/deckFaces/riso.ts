/** 포스터: 두 가지 잉크를 겹쳐 찍은 벽보. 글씨가 크고, 색 면이 쪽의 끝까지 찬다 */
import { split, styleOf, twoDigits } from "../deckKit";
import { pen, pens } from "../deckPen";
import { rect, TPart, words } from "../deckShapes";
import { leadOf, underLead } from "./body";
import { digit, pageNumber, saidSize, TDeckFace } from "./face";

/** 노랑과 분홍이 겹친 자리 */
const OVER = "#ff7a2e";

/** 망점: 아래로 갈수록 굵어진다 */
const halftone = (x: number, y: number, cols: number, rows: number, gap: number, fill: string): TPart[] =>
  pens(
    Array.from({ length: cols * rows }, (_, i) => {
      const row = Math.floor(i / cols);
      return `O${x + (i % cols) * gap + ((row % 2) * gap) / 2} ${y + row * gap * 0.86} ${(gap * (0.12 + row * 0.04)).toFixed(1)}`;
    }),
    { fill },
  );

type TDisc = readonly [x: number, y: number, r: number];
const PINK_DISC: TDisc = [920, 214, 246];
const YELLOW_DISC: TDisc = [1130, 380, 214];
/** 두 동그라미가 겹친 자리 */
const lens = (one: TDisc, other: TDisc) => {
  const arc = ([x, y, r]: TDisc, [ox, oy, or]: TDisc) => {
    const [away, apart] = [Math.atan2(oy - y, ox - x), Math.hypot(ox - x, oy - y)];
    const half = Math.acos((r ** 2 + apart ** 2 - or ** 2) / (2 * r * apart));
    return Array.from({ length: 25 }, (_, i) => away - half + (half * i) / 12).map((turn) => `${(x + r * Math.cos(turn)).toFixed(1)} ${(y + r * Math.sin(turn)).toFixed(1)}`);
  };
  return `M${[...arc(one, other), ...arc(other, one)].join("L")}Z`;
};

/** 색 면과 그 위의 글자 색 */
const inks = (at: number, [pink, yellow, blue, orange]: readonly string[], ink: string) => [
  { fill: pink, ink },
  { fill: yellow, ink },
  { fill: blue, ink: "#ffffff" },
  { fill: orange, ink },
][at % 4];

export const riso: TDeckFace = {
  cover: ({ kicker, title, sub, foot }, look) => {
    const type = styleOf(look);
    const [pink, yellow] = look.art;
    return {
      background: look.paper,
      elements: [
        pen(`O${PINK_DISC.join(" ")}`, { fill: pink }),
        pen(`O${YELLOW_DISC.join(" ")}`, { fill: yellow }),
        pen(lens(PINK_DISC, YELLOW_DISC), { fill: OVER }),
        ...halftone(720, 24, 11, 6, 38, look.main),
        rect(0, 660, 1280, 60, look.main),
        rect(0, 0, 40, 660, look.main),
        words(kicker, 92, 66, 560, 48, type.title(24, look.main, { valign: "middle" })),
        words(title, 92, 262, 1000, 250, type.title(76, look.ink, { valign: "bottom", spacing: 98 })),
        words(sub, 92, 534, 780, 80, type.text(23, look.ink, { bold: true, valign: "middle" })),
        words(foot, 92, 668, 1096, 44, type.text(18, look.on, { bold: true, valign: "middle" })),
      ],
    };
  },
  statement: ({ kicker, title, text }, look, { w }) => {
    const type = styleOf(look);
    return {
      background: look.deep,
      elements: [
        pen(`O${w - 40} 20 160`, { fill: look.spark }),
        ...halftone(w - 350, 500, 9, 5, 42, look.soft),
        rect(80, 84, 180, 14, look.soft),
        words(kicker, 80, 128, w - 420, 48, type.title(23, look.soft, { valign: "middle" })),
        words(title, 80, 190, w - 160, 270, type.title(saidSize(title, 62), look.on, { valign: "middle", spacing: 108 })),
        words(text, 80, 494, Math.min(w - 470, 780), 120, type.text(23, look.on, { bold: true })),
      ],
    };
  },
  stage: (look, title, page, { w }) => ({
    background: look.paper,
    elements: [
      rect(0, 0, w, 150, look.main),
      pen(`M${w - 210} 0H${w}V150H${w - 120}Z`, { fill: look.spark }),
      pageNumber(look, twoDigits(page), w - 96, 59, look.ink, "center"),
      words(title, 64, 26, w - 330, 98, styleOf(look).title(44, look.on, { valign: "middle", spacing: 100 })),
    ],
    area: { x: 64, y: 182, w: w - 128, h: 490 },
  }),
  card: (look, { x, y, w, h }, at) => {
    const { fill, ink } = inks(at, look.art, look.ink);
    return { parts: [rect(x, y, w, h, fill)], ink, dim: ink, accent: ink };
  },
  badge: (look, [x, y], at) => {
    const { fill, ink } = inks(at, look.art, look.ink);
    return [rect(x - 28, y - 28, 56, 56, fill), digit(look, [x, y], at, ink, 28)];
  },
  row: (look, { x, y, w }) => [rect(x, y, w, 5, look.main)],
  trail: () => [],
  head: (look) => ({ fill: look.main, color: look.on }),
  under: () => [],
  bodies: {
    // 색 면이 쪽의 바닥까지 내려온다
    points: ({ lead, items }, look, area) => {
      const type = styleOf(look);
      const { y } = underLead(lead, area);
      const top = lead ? y : 150;
      return [
        ...leadOf(lead, look, area),
        ...split({ x: 0, y: top, w: 1280, h: 720 - top }, items.length, 0).flatMap((cell, i) => {
          const { fill, ink } = inks(i, look.art, look.ink);
          return [
            rect(cell.x, cell.y, cell.w, cell.h, fill),
            words(String(i + 1), cell.x + 34, top + 28, 200, 96, type.title(64, ink, { valign: "middle", spacing: 90 })),
            words(items[i].title, cell.x + 34, top + 142, cell.w - 60, 56, type.title(27, ink, { valign: "middle" })),
            words(items[i].text, cell.x + 34, top + 208, cell.w - 60, cell.h - 240, type.text(20, ink, { spacing: 140, bold: true })),
          ];
        }),
      ];
    },
    // 화살표 띠가 이어지고 설명은 그 아래에 선다
    steps: ({ items }, look, { y, h }) => {
      const type = styleOf(look);
      return split({ x: 24, y, w: 1232, h }, items.length, 0).flatMap(({ x, w }, i) => {
        const { fill, ink } = inks(i, look.art, look.ink);
        const notch = i ? `L${x + 30} ${y + 79}` : "";
        return [
          pen(`M${x} ${y + 4}H${x + w - 34}L${x + w - 4} ${y + 79}L${x + w - 34} ${y + 154}H${x}${notch}Z`, { fill }),
          words(items[i].title, x + (i ? 44 : 28), y + 22, w - 88, 114, type.title(27, ink, { valign: "middle", spacing: 104 })),
          words(String(i + 1), x + 26, y + 182, 100, 78, type.title(50, look.main, { valign: "middle", spacing: 90 })),
          words(items[i].text, x + 26, y + 268, w - 52, h - 280, type.text(20, look.ink, { spacing: 140, bold: true })),
        ];
      });
    },
  },
};
