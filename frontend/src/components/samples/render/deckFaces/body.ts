/** 발표에만 있는 스타일들이 함께 쓰는 본문. 글의 자리는 같고, 칸과 번호와 이음은 스타일(face)이 그린다. */
import type { TDeckLook } from "../../deckLooks";
import type { TSlidePage } from "../../types";
import { ROW_TITLE, split, stack, styleOf, tableOf, TArea, TPageSpec, TRoom } from "../deckKit";
import { TPart, words } from "../deckShapes";
import type { TDeckFace, TSpot } from "./face";

type TBody<Kind extends TSlidePage["kind"]> = (page: Extract<TSlidePage, { kind: Kind }>, look: TDeckLook, area: TArea, face: TDeckFace) => TPart[];
const PAD = 28;
const LEAD = 60;

const agenda: TBody<"agenda"> = ({ items }, look, area, face) => {
  const type = styleOf(look);
  return stack(area, items.length).flatMap((line, i) => {
    const { x, y, w, h } = line;
    return [
      ...face.row(look, line, i),
      ...face.badge(look, [x + 36, y + h / 2], i),
      words(items[i].title, x + 88, y + 6, items[i].text ? ROW_TITLE : w - 104, h - 12, type.title(23, look.ink, { valign: "middle" })),
      words(items[i].text, x + 356, y + 6, w - 372, h - 12, type.text(19, look.dim, { valign: "middle" })),
    ];
  });
};

/** 칸들 위에 놓는 한 줄 */
export const leadOf = (lead: string | undefined, look: TDeckLook, { x, y, w }: TArea): TPart[] =>
  lead ? [words(lead, x, y - 8, w, LEAD - 4, styleOf(look).text(19, look.ink, { valign: "middle" }))] : [];
export const underLead = (lead: string | undefined, area: TArea): TArea => (lead ? { ...area, y: area.y + LEAD, h: area.h - LEAD } : area);

const points: TBody<"points"> = ({ lead, items }, look, area, face) => {
  const type = styleOf(look);
  return [
    ...leadOf(lead, look, area),
    ...split(underLead(lead, area), items.length).flatMap((cell, i) => {
      const { x, y, w, h } = cell;
      const { parts, ink, dim } = face.card(look, cell, i, "points");
      return [
        ...parts,
        ...face.badge(look, [x + PAD + 26, y + PAD + 30], i),
        words(items[i].title, x + PAD, y + 104, w - PAD * 2, 48, type.title(24, ink, { valign: "middle" })),
        words(items[i].text, x + PAD, y + 160, w - PAD * 2 + 12, h - 184, type.text(20, dim, { spacing: 140 })),
      ];
    }),
  ];
};

const steps: TBody<"steps"> = ({ items }, look, area, face) => {
  const type = styleOf(look);
  const dip = face.dip ?? (() => 0);
  const down = face.dip ? 28 : 64;
  const cells = split({ ...area, y: area.y + down, h: area.h - down }, items.length, 20);
  const spots = cells.map(({ x, y }, i): TSpot => [x + 32, y + 32 + dip(i)]);
  return [
    ...(face.mat?.(look, area) ?? []),
    ...(items.length > 1 ? face.trail(look, spots) : []),
    ...cells.flatMap(({ x, y, w, h }, i) => [
      ...face.badge(look, spots[i], i),
      words(items[i].title, x + 4, y + 84 + dip(i), w - 4, 52, type.title(26, look.ink, { valign: "middle" })),
      words(items[i].text, x + 4, y + 144 + dip(i), w - 8, h - 152 - dip(i), type.text(20, look.dim, { spacing: 140 })),
    ]),
  ];
};

const figures: TBody<"figures"> = ({ items }, look, area, face) => {
  const type = styleOf(look);
  return split(area, items.length).flatMap((cell, i) => {
    const { x, y, w, h } = cell;
    const { parts, ink, dim, accent } = face.card(look, cell, i, "figures");
    const top = y + Math.max(40, (h - 290) / 2);
    return [
      ...parts,
      words(items[i].value, x + 14, top, w - 28, 116, type.title(58, accent, { align: "center", valign: "middle" })),
      words(items[i].label, x + 24, top + 126, w - 48, 46, type.title(23, ink, { align: "center", valign: "middle" })),
      words(items[i].text, x + PAD, top + 178, w - PAD * 2, y + h - top - 200, type.text(20, dim, { align: "center" })),
    ];
  });
};

const compare: TBody<"compare"> = ({ sides }, look, area, face) => {
  const type = styleOf(look);
  return split(area, sides.length, 32).flatMap((cell, i) => {
    const { x, y, w, h } = cell;
    const { parts, ink, accent } = face.card(look, cell, i, "compare");
    return [
      ...parts,
      words(sides[i].title, x + PAD, y + 28, w - PAD * 2, 52, type.title(26, accent, { valign: "middle" })),
      words(sides[i].items, x + PAD, y + 100, w - PAD * 2, h - 128, type.text(21, ink, { gap: 12, bullet: true })),
    ];
  });
};

const table: TBody<"table"> = ({ rows }, look, area, face) => {
  const grid = tableOf(rows, area, { head: face.head(look), ink: look.ink, accent: look.main, rule: look.line, first: 0.2 });
  return [...face.under(look, { ...area, h: grid.h as number }), grid];
};

const BODIES = { agenda, points, steps, figures, compare, table };

export const drawFace = (page: TSlidePage, look: TDeckLook, face: TDeckFace, index: number, room: TRoom): TPageSpec => {
  if (page.kind === "cover") return face.cover(page, look);
  if (page.kind === "statement") return face.statement(page, look, room);
  if (page.kind === "end") return face.statement({ kicker: page.foot, title: page.title, text: page.text }, look, room);
  const { background, elements, area } = face.stage(look, page.title, index + 1, room);
  const own = page.kind === "table" ? undefined : face.bodies?.[page.kind];
  const body = (own ?? BODIES[page.kind]) as (page: TSlidePage, look: TDeckLook, area: TArea, face: TDeckFace) => TPart[];
  return { background, elements: [...elements, ...body(page, look, area, face)] };
};
