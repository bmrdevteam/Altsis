import type { TLook } from "../looks";
import type { TDeckContent, TSlidePage } from "../types";
import { coverArt, ridge } from "./deckArt";
import { box, disc, PAGE, rect, rounded, shape, TPart, words, TWords } from "./deckShapes";

/** 학교 컴퓨터의 파워포인트에 늘 있는 글꼴과, 앱에 있는 명조. 명조가 없는 곳에서는 기본 글꼴로 보인다. */
export const SANS = "맑은 고딕";
export const SERIF = "Noto Serif KR";

type TArea = { x: number; y: number; w: number; h: number };
/** 글이 쓰는 쪽의 크기. 오른쪽에 그림을 두면 좁다 */
type TRoom = typeof PAGE;
type TTone = { ink: string; dim: string; accent: string; mark: string; card: string; cardInk: string; edge?: string; bold: boolean };
/** 본문 쪽의 바탕: 제목을 놓고 남은 자리를 준다 */
type TStage = { background: string; parts: TPart[]; area: TArea; tone: TTone };
export type TPageSpec = { background: string; elements: TPart[] };

const styleOf = (look: TLook) => ({
  title: (size: number, color: string, rest: Partial<TWords> = {}): TWords => ({ size, color, font: look.serif ? SERIF : SANS, bold: look.frame !== "air", ...rest }),
  text: (size: number, color: string, rest: Partial<TWords> = {}): TWords => ({ size, color, font: SANS, spacing: 130, ...rest }),
});

const stage = (look: TLook, title: string, page: number, { w }: TRoom): TStage => {
  const middle = w / 2;
  const type = styleOf(look);
  const number = String(page).padStart(2, "0");
  const light: TTone = { ink: look.ink, dim: look.dim, accent: look.main, mark: look.spark, card: look.soft, cardInk: look.ink, bold: true };
  switch (look.frame) {
    case "block":
      return {
        background: look.paper,
        parts: [
          rect(0, 0, 352, PAGE.h, look.deep),
          rect(352, 0, 8, PAGE.h, look.spark),
          words(number, 48, 56, 200, 40, type.text(16, look.onDim, { bold: true })),
          words(title, 48, 100, 270, 260, type.title(title.length > 12 ? 27 : 32, look.on, { spacing: 122 })),
        ],
        area: { x: 424, y: 72, w: w - 488, h: 576 },
        tone: light,
      };
    case "band":
      return {
        background: look.paper,
        parts: [
          rect(0, 0, PAGE.w, 14, look.art[0]),
          rect(0, 14, PAGE.w, 6, look.art[2]),
          rect(0, 20, PAGE.w, 6, look.art[1]),
          words(title, 72, 62, w - 144, 62, type.title(34, look.deep, { align: "center", valign: "middle" })),
          rect(middle - 36, 134, 24, 6, look.art[0]),
          rect(middle - 12, 134, 24, 6, look.art[1]),
          rect(middle + 12, 134, 24, 6, look.art[2]),
          words(number, w - 150, 670, 78, 28, type.text(12, look.dim, { align: "right" })),
        ],
        area: { x: 72, y: 184, w: w - 144, h: 464 },
        tone: light,
      };
    case "air":
      return {
        background: "#f3f5f8",
        parts: [
          words(title, 96, 78, w - 280, 64, type.title(36, look.ink, { valign: "middle" })),
          rect(96, 158, 56, 3, look.main),
          words(number, w - 174, 96, 78, 30, type.text(13, look.main, { align: "right" })),
        ],
        area: { x: 96, y: 212, w: w - 192, h: 424 },
        tone: { ...light, card: "#ffffff", bold: false },
      };
    case "round":
      return {
        background: look.deep,
        parts: [
          disc(1210, 60, 130, look.art[1]),
          disc(1060, -10, 70, look.art[0]),
          words(title, 72, 50, Math.min(900, w - 144), 66, type.title(36, look.ink, { valign: "middle" })),
          rounded(40, 142, w - 80, 538, 36, look.paper),
          words(number, w - 150, 640, 78, 26, type.text(12, look.dim, { align: "right" })),
        ],
        area: { x: 84, y: 186, w: w - 168, h: 444 },
        tone: light,
      };
    case "grid":
      return {
        background: look.paper,
        parts: [
          rect(64, 48, w - 128, 6, look.ink),
          words(number, 64, 72, 190, 100, type.title(60, look.main, { valign: "top", spacing: 90 })),
          words(title, 300, 78, w - 364, 80, type.title(40, look.ink, { spacing: 105 })),
        ],
        area: { x: 300, y: 208, w: w - 364, h: 448 },
        tone: { ...light, card: look.paper, edge: look.ink },
      };
    default:
      return {
        background: look.paper,
        parts: [
          box(28, 28, w - 56, 664, look.ink, 3),
          box(38, 38, w - 76, 644, look.ink, 0.75),
          words(title, 92, 72, w - 184, 64, type.title(34, look.ink, { align: "center", valign: "middle" })),
          rect(middle - 40, 146, 80, 2, look.ink),
          words(number, w - 180, 640, 104, 26, type.text(12, look.dim, { align: "right" })),
        ],
        area: { x: 92, y: 190, w: w - 184, h: 440 },
        tone: { ...light, edge: look.line, card: look.paper },
      };
  }
};

const panel = (look: TLook, tone: TTone, { x, y, w, h }: TArea): TPart =>
  look.frame === "grid"
    ? rect(x, y, w, 4, look.ink)
    : look.frame === "round"
      ? rounded(x, y, w, h, 24, tone.card)
      : shape("rect", x, y, w, h, tone.card, tone.edge ? { stroke: { color: tone.edge, widthPt: 1 } } : {});

/** 자리를 가로로 나눈 칸들 */
const split = ({ x, y, w, h }: TArea, count: number, gap = 24): TArea[] => {
  const width = (w - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x: x + i * (width + gap), y, w: width, h }));
};
const stack = ({ x, y, w, h }: TArea, count: number, gap = 0): TArea[] => {
  const height = (h - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x, y: y + i * (height + gap), w, h: height }));
};
/** 제목이 왼쪽에 서는 짜임은 본문을 줄로 쌓는다 */
const isStacked = (look: TLook) => look.frame === "block" || look.frame === "grid";

type TBody<Kind extends TSlidePage["kind"]> = (page: Extract<TSlidePage, { kind: Kind }>, look: TLook, area: TArea, tone: TTone) => TPart[];

/** 줄의 제목이 쓰는 너비. 옆의 설명과 틈을 둔다 */
const ROW_TITLE = 252;

const rowsOf = (look: TLook, items: { title: string; text: string }[], area: TArea, tone: TTone): TPart[] => {
  const type = styleOf(look);
  return stack(area, items.length).flatMap(({ x, y, w, h }, i) => [
    ...(i || look.frame === "grid" ? [rect(x, y, w, look.frame === "grid" ? 2 : 1, tone.edge ?? look.line)] : []),
    words(String(i + 1).padStart(2, "0"), x, y + 8, 84, h - 16, type.title(26, tone.accent, { valign: "middle" })),
    words(items[i].title, x + 84, y + 8, items[i].text ? ROW_TITLE : w - 84, h - 16, type.title(23, tone.ink, { valign: "middle", bold: true })),
    words(items[i].text, x + 352, y + 8, w - 352, h - 16, type.text(19, tone.dim, { valign: "middle" })),
  ]);
};

const points: TBody<"points"> = ({ lead, items }, look, whole, tone) => {
  const type = styleOf(look);
  const head = lead ? 72 : 0;
  const area = { ...whole, y: whole.y + head, h: whole.h - head };
  const intro = lead ? [words(lead, whole.x, whole.y - 6, whole.w, 60, type.text(18, tone.ink, { valign: "middle", ...(!isStacked(look) && look.frame !== "air" && { align: "center" as const }) }))] : [];
  if (isStacked(look)) return [...intro, ...rowsOf(look, items, area, tone)];
  return [
    ...intro,
    ...split(area, items.length).flatMap((cell, i) => {
      const { x, y, w } = cell;
      const color = look.frame === "band" || look.frame === "round" ? look.art[i % 3] : tone.accent;
      const mark = look.frame === "round" ? [disc(x + 58, y + 62, 30, color), words(String(i + 1), x + 28, y + 40, 60, 44, type.title(20, "#ffffff", { align: "center", valign: "middle" }))] : [words(String(i + 1).padStart(2, "0"), x + 28, y + 30, w - 56, 50, type.title(28, color, { valign: "middle" }))];
      return [
        panel(look, tone, cell),
        ...(look.frame === "band" ? [rect(x, y, w, 8, color)] : []),
        ...mark,
        words(items[i].title, x + 28, y + 106, w - 56, 44, type.title(24, tone.cardInk, { bold: true, valign: "middle" })),
        words(items[i].text, x + 28, y + 160, w - 48, cell.h - 184, type.text(18, tone.dim, { spacing: 145 })),
      ];
    }),
  ];
};

const steps: TBody<"steps"> = ({ items }, look, area, tone) => {
  const type = styleOf(look);
  if (isStacked(look)) return rowsOf(look, items, area, tone);
  const cells = split({ ...area, y: area.y + 48, h: area.h - 48 }, items.length, 20);
  const middle = cells[0].y + 40;
  return [
    rect(cells[0].x + 28, middle - 1.5, area.w - cells[0].w, 3, tone.edge ?? look.line),
    ...cells.flatMap(({ x, y, w, h }, i) => [
      disc(x + 28, middle, 28, i < items.length - 1 ? tone.accent : look.frame === "band" ? tone.mark : tone.ink),
      words(String(i + 1), x, y + 18, 56, 44, type.title(20, "#ffffff", { align: "center", valign: "middle" })),
      words(items[i].title, x, y + 98, w, 56, type.title(27, tone.ink, { bold: true, valign: "middle" })),
      words(items[i].text, x, y + 160, w - 8, h - 170, type.text(20, tone.dim, { spacing: 145 })),
    ]),
  ];
};

const figures: TBody<"figures"> = ({ items }, look, area, tone) => {
  const type = styleOf(look);
  if (isStacked(look))
    return stack(area, items.length).flatMap(({ x, y, w, h }, i) => [
      ...(i || look.frame === "grid" ? [rect(x, y, w, look.frame === "grid" ? 2 : 1, tone.edge ?? look.line)] : []),
      words(items[i].value, x, y + 6, 330, h - 12, type.title(60, tone.accent, { valign: "middle", spacing: 95 })),
      words(items[i].label, x + 344, y + h / 2 - 46, w - 344, 42, type.title(22, tone.ink, { valign: "bottom", bold: true })),
      words(items[i].text, x + 344, y + h / 2, w - 344, 60, type.text(19, tone.dim)),
    ]);
  return split(area, items.length).flatMap((cell, i) => {
    const { x, y, w, h } = cell;
    const color = look.frame === "band" || look.frame === "round" ? look.art[i % 2 ? 1 : look.frame === "round" ? 3 : 0] : tone.accent;
    return [
      panel(look, tone, cell),
      words(items[i].value, x + 16, y + 56, w - 32, 120, type.title(60, look.frame === "round" && i % 2 ? look.main : color, { align: "center", valign: "middle" })),
      words(items[i].label, x + 24, y + 196, w - 48, 44, type.title(22, tone.cardInk, { align: "center", valign: "middle", bold: true })),
      words(items[i].text, x + 32, y + 250, w - 64, h - 274, type.text(19, tone.dim, { align: "center" })),
    ];
  });
};

const compare: TBody<"compare"> = ({ sides }, look, area, tone) => {
  const type = styleOf(look);
  return split(area, sides.length, 28).flatMap((cell, i) => {
    const { x, y, w, h } = cell;
    const band = look.frame === "band" ? look.art[i] : look.frame === "round" ? look.art[i ? 3 : 0] : i ? tone.accent : look.deep;
    const top = look.frame === "air" || look.frame === "rule" || look.frame === "grid";
    return [
      panel(look, tone, cell),
      ...(top ? [] : [look.frame === "round" ? rounded(x, y, w, 72, 24, band) : rect(x, y, w, 72, band)]),
      words(sides[i].title, x + (look.frame === "grid" ? 0 : 28), y + 14, w - 56, 48, type.title(24, top ? tone.accent : look.frame === "round" && !i ? look.ink : "#ffffff", { valign: "middle", bold: true })),
      words(sides[i].items, x + (look.frame === "grid" ? 0 : 28), y + 100, w - 56, h - 124, type.text(21, tone.cardInk, { gap: 14, bullet: true })),
    ];
  });
};

const grid: TBody<"table"> = ({ rows }, look, area, tone) => {
  const head = { air: { fill: "#e4e9f1", color: look.main }, round: { fill: look.spark, color: look.ink }, rule: { fill: "#e4e4e4", color: look.ink } };
  const top = head[look.frame as keyof typeof head] ?? { fill: look.deep, color: look.on };
  const height = Math.min(area.h, rows.length * 82);
  const first = area.w * (isStacked(look) ? 0.18 : 0.22);
  const count = rows[0].length;
  // 세 칸이면 긴 글이 오는 가운데를 넓힌다
  const last = count === 3 ? area.w * 0.27 : (area.w - first) / (count - 1);
  const rest = count === 3 ? area.w - first - last : last;
  return [
    {
      type: "table",
      ...area,
      h: height,
      colWidths: rows[0].map((_, i) => (!i ? first : i === count - 1 ? last : rest)),
      rowHeights: rows.map(() => height / rows.length),
      sizePt: 19,
      font: SANS,
      color: tone.ink,
      padX: 18,
      header: { ...top, bold: true, sizePt: 18 },
      rule: { color: tone.edge ?? look.line, widthPt: 1 },
      rows: rows.map((row, r) => row.map((text, c) => (c || !r ? text : { text, bold: true, color: tone.accent }))),
    },
  ];
};

const agenda: TBody<"agenda"> = ({ items }, look, area, tone) => rowsOf(look, items, area, tone);

const cover = ({ kicker, title, sub, foot }: Extract<TSlidePage, { kind: "cover" }>, look: TLook): TPageSpec => {
  const type = styleOf(look);
  const art = coverArt(look);
  const pill = 72 + kicker.length * 19;
  switch (look.frame) {
    case "band":
      return {
        background: look.paper,
        elements: [
          ...art,
          words(kicker, 140, 130, 1000, 40, type.title(20, look.spark, { align: "center", valign: "middle" })),
          words(title, 90, 180, 1100, 190, type.title(54, look.deep, { align: "center", valign: "middle", spacing: 110 })),
          words(sub, 140, 386, 1000, 48, type.text(20, look.ink, { align: "center", valign: "middle" })),
          words(foot, 140, 470, 1000, 36, type.text(15, look.dim, { align: "center", valign: "middle" })),
        ],
      };
    case "air":
      return {
        background: look.cover,
        elements: [
          ...art,
          words(kicker, 96, 130, 560, 40, type.title(18, look.main, { valign: "middle" })),
          words(title, 96, 184, 640, 230, type.title(52, look.ink, { spacing: 122 })),
          rect(96, 444, 56, 3, look.main),
          words(sub, 96, 466, 560, 70, type.text(19, look.dim)),
          words(foot, 96, 610, 560, 36, type.text(14, look.dim)),
        ],
      };
    case "grid":
      return {
        background: look.paper,
        elements: [
          ...art,
          words(title, 64, 200, 900, 256, type.title(68, look.ink, { valign: "bottom", spacing: 100 })),
          words(kicker, 64, 500, 280, 80, type.text(18, look.main, { bold: true })),
          words(sub, 360, 500, 520, 90, type.text(20, look.ink)),
          words(foot, 900, 500, 316, 90, type.text(15, look.ink, { align: "right" })),
        ],
      };
    case "rule":
      return {
        background: look.paper,
        elements: [
          ...art,
          words(kicker, 88, 96, 700, 40, type.title(20, look.dim, { bold: false, valign: "middle" })),
          words(title, 88, 144, 820, 190, type.title(54, look.ink, { spacing: 112 })),
          words(sub, 88, 340, 760, 44, type.text(19, look.ink)),
          words(foot, 88, 392, 760, 36, type.text(14, look.dim)),
        ],
      };
    case "round":
      return {
        background: look.deep,
        elements: [
          ...art,
          ...(kicker ? [rounded(80, 92, pill, 48, 24, look.main)] : []),
          words(kicker, 88, 96, pill - 16, 40, type.text(16, "#ffffff", { bold: true, align: "center", valign: "middle", spacing: 100 })),
          words(title, 80, 172, 780, 210, type.title(56, look.ink, { spacing: 112 })),
          words(sub, 80, 400, 600, 76, type.text(20, look.onDim)),
          words(foot, 80, 606, 520, 36, type.text(15, look.onDim)),
        ],
      };
    default:
      return {
        background: look.deep,
        elements: [
          ...art,
          words(kicker, 88, 76, 760, 40, type.text(18, look.onDim, { bold: true, valign: "middle" })),
          words(title, 88, 122, 800, 200, type.title(56, look.on, { spacing: 112 })),
          words(sub, 88, 334, 700, 50, type.text(20, look.art[3])),
          words(foot, 88, 384, 700, 36, type.text(15, look.onDim)),
        ],
      };
  }
};

/** 큰 물음이나 한 문장만 놓는 쪽. 마지막 쪽도 같은 짜임이다 */
const statement = (kicker: string, title: string, text: string, look: TLook, room: TRoom): TPageSpec => {
  const type = styleOf(look);
  const dark = look.frame !== "air" && look.frame !== "round" && look.frame !== "rule";
  const back = look.frame === "grid" ? look.main : look.frame === "air" ? look.cover : look.frame === "rule" ? look.paper : look.deep;
  const [ink, dim, mark] = look.frame === "grid" ? ["#ffffff", "#ffffff", "#ffffff"] : dark ? [look.on, look.onDim, look.art[2]] : [look.ink, look.frame === "round" ? look.onDim : look.dim, look.main];
  const center = look.frame === "band" || look.frame === "rule";
  const align = center ? ("center" as const) : ("left" as const);
  const width = room.w - 192;
  const extra: TPart[] = {
    block: [ridge(560, 160, [60, 100, 40, 110, 50, 120, 70], look.main), ridge(620, 100, [40, 20, 60, 30, 70, 20, 60], "#0e2347")],
    band: [rect(0, 0, 1280, 10, look.art[2]), rect(0, 710, 1280, 10, look.art[2]), rect(0, 10, 1280, 10, look.art[1]), rect(0, 700, 1280, 10, look.art[1])],
    air: [rect(96, 176, 56, 3, look.main)],
    round: [disc(1230, 690, 210, look.art[0]), disc(1040, 730, 100, look.art[1])],
    grid: [rect(64, 48, room.w - 128, 6, "#ffffff")],
    rule: [box(28, 28, room.w - 56, 664, look.ink, 3), box(38, 38, room.w - 76, 644, look.ink, 0.75)],
  }[look.frame];
  return {
    background: back,
    elements: [
      ...extra,
      ...(kicker ? [words(kicker, 96, 196, width, 40, type.text(18, mark, { align, bold: true, valign: "middle" }))] : []),
      words(title, 96, 234, width, 220, type.title(52, ink, { align, valign: "middle", spacing: 122 })),
      words(text, 96, 462, center ? width : Math.min(width, 900), 90, type.text(20, dim, { align })),
    ],
  };
};

const draw = (page: TSlidePage, look: TLook, index: number, room: TRoom): TPageSpec => {
  if (page.kind === "cover") return cover(page, look);
  if (page.kind === "statement") return statement(page.kicker, page.title, page.text, look, room);
  if (page.kind === "end") return statement(page.foot, page.title, page.text, look, room);
  const { background, parts, area, tone } = stage(look, page.title, index + 1, room);
  const body = { agenda, points, steps, figures, compare, table: grid }[page.kind] as (page: TSlidePage, look: TLook, area: TArea, tone: TTone) => TPart[];
  return { background, elements: [...parts, ...body(page, look, area, tone)] };
};

const isEmptyText = ({ type, paragraphs }: TPart) =>
  type === "text" && (paragraphs as { runs: { text: string }[] }[]).every(({ runs }) => runs.every(({ text }) => !text));

/** 쪽 하나의 사양. 적지 않은 글의 칸은 만들지 않는다. */
export const drawPage = (page: TSlidePage, look: TLook, index: number, room: TRoom = PAGE): TPageSpec => {
  const { background, elements } = draw(page, look, index, room);
  return { background, elements: elements.filter((part) => !isEmptyText(part)) };
};

/** 쪽 번호가 놓이는 자리 */
export const numberSpot = (look: TLook, room: TRoom = PAGE) => {
  const number = drawPage({ kind: "agenda", title: "", items: [] }, look, 0, room).elements.find(({ type }) => type === "text");
  return number as TPart & { x: number; y: number };
};

/** 내용에 스타일을 입힌 쪽 사양. 엔진이 파워포인트 파일로 만든다(deckOf). */
export const drawPages = ({ pages }: TDeckContent, look: TLook): TPageSpec[] => pages.map((page, i) => drawPage(page, look, i));
