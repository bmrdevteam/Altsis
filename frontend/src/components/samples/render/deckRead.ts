/**
 * 발표의 쪽 하나를 견본의 내용으로 되읽는다. 파일에는 「표지」「차례」 같은 뜻이 남지 않으므로,
 * 짜임마다 그려 보고 자리가 모두 같은 것을 찾는다. 하나라도 옮겼거나 빠졌으면 알아보지 못한 쪽이다(null).
 */
import type { TWornLine, TWornPage, TWornPart } from "components/deck/deckBundle";
import type { TDeckLook } from "../deckLooks";
import type { TSlidePage } from "../types";
import { drawPage } from "./deck";
import type { TPageSpec } from "./deckKit";
import type { TPart } from "./deckShapes";

/** 그려 볼 때 글 대신 넣는 표. 그린 뒤 이 글이 있는 자리가 그 칸이다. */
const token = (name: string) => `⟦${name}⟧`;
const TOKEN = /^⟦.+⟧$/;
/** 쪽 번호가 놓이는 자리를 찾는 수 */
const PAGE_MARK = 8887;
/** 파일에 적으며 생기는 어긋남(px) */
const NEAR = 1.5;
/** 줄의 제목 칸은 2026-12-27까지 이만큼 더 넓었다. 그때 만든 발표도 알아본다 */
const ONCE_WIDER = 20;
const MOST_ITEMS = 8;

export type TSpecRun = {
  text: string;
  sizePt: number;
  color: string;
  font: string;
  bold?: boolean;
};
export type TSpecLine = { align: string; bullet?: boolean; runs: TSpecRun[] };
type TPlaced = TPart & {
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: unknown;
  paragraphs?: TSpecLine[];
};
export type TReadPage = {
  content: TSlidePage;
  /** 쪽 번호(0부터) */
  index: number;
  /** 글 대신 표를 넣은 같은 짜임의 쪽 */
  shell: TSlidePage;
  /** 그린 차례대로, 쪽에 있는 요소 */
  parts: TWornPart[];
};

export const placed = (spec: TPageSpec) => spec.elements as TPlaced[];
const isNear = (a: number, b: number) => Math.abs(a - b) <= NEAR;
export const wordsOf = (part: TPlaced): string => (part.paragraphs ?? []).map(({ runs }) => runs[0].text).join("\n");
export const tokenIn = (part: TPlaced): string | null => (TOKEN.test(wordsOf(part)) ? wordsOf(part) : null);
export const drawShell = (shell: TSlidePage, look: TDeckLook) => drawPage(shell, look, PAGE_MARK);

const textOf = (lines: TWornLine[] = []) => lines.map(({ runs }) => runs.map(({ text }) => text).join("")).join("\n");

/* ── 짜임의 본 ── */

const upTo = <T>(count: number, make: (n: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i + 1));
const items = (n: number) => upTo(n, (i) => ({ title: token(`${i}`), text: token(`${i}t`) }));
/** 제목만 있는 목록(Alter가 쓴 쪽에는 설명이 없을 수 있다) */
const names = (n: number) => upTo(n, (i) => ({ title: token(`${i}`), text: "" }));
const title = token("title");
const TEXT = { kicker: token("kicker"), title, text: token("text") };

/** 그려 볼 짜임들. 왼쪽에 제목이 서는 스타일에서는 차례·나눠 보기·순서가 똑같이 그려진다(kindOf). */
const shells = ({ parts }: TWornPage): TSlidePage[] => {
  const table = parts.find(({ kind }) => kind === "table");
  return [
    ...["", token("kicker")].flatMap((kicker) =>
      ["", token("sub")].flatMap((sub) => ["", token("foot")].map((foot): TSlidePage => ({ kind: "cover", kicker, title, sub, foot }))),
    ).reverse(),
    { kind: "statement", ...TEXT },
    { kind: "statement", ...TEXT, kicker: "" },
    { kind: "statement", ...TEXT, text: "" },
    { kind: "statement", ...TEXT, kicker: "", text: "" },
    ...upTo(MOST_ITEMS, items).flatMap((list): TSlidePage[] => [
      { kind: "points", title, items: list },
      { kind: "points", title, lead: token("lead"), items: list },
      { kind: "steps", title, items: list },
      { kind: "agenda", title, items: list },
      {
        kind: "figures",
        title,
        items: list.map((item, i) => ({
          ...item,
          label: item.title,
          value: token(`${i}v`),
        })),
      },
      {
        kind: "compare",
        title,
        sides: list.map((item) => ({ title: item.title, items: [item.text] })),
      },
    ]),
    ...upTo(MOST_ITEMS, names).flatMap((list): TSlidePage[] => [
      { kind: "points", title, items: list },
      { kind: "steps", title, items: list },
      { kind: "agenda", title, items: list },
      { kind: "figures", title, items: list.map((item, i) => ({ value: token(`${i}v`), label: item.title, text: "" })) },
    ]),
    ...(table?.rows?.[0]?.length
      ? [
          {
            kind: "table" as const,
            title,
            rows: table.rows.map((row, r) => row.map((_, c) => token(`${r}:${c}`))),
          },
        ]
      : []),
  ];
};

/** 똑같이 그려지는 셋을 글로 가른다. 줄을 나눈 짧은 글은 순서, 넷 이상이면 차례, 아니면 나눠 보기 */
const kindOf = (page: TSlidePage): TSlidePage => {
  if (page.kind !== "points" || page.lead) return page;
  const kind = page.items.some(({ text }) => text.includes("\n")) ? "steps" : page.items.length > 3 ? "agenda" : "points";
  return { ...page, kind };
};
const isStacked = ({ frame }: TDeckLook) => frame === "block" || frame === "grid";

/* ── 맞춰 보기 ── */

/** 너비는 글의 길이를 따르는 것이 있어 글을 읽은 뒤에 본다 */
const sits = (part: TWornPart, spec: TPlaced, wide: boolean) =>
  part.kind === spec.type &&
  isNear(part.x, spec.x) &&
  isNear(part.y, spec.y) &&
  (spec.type === "table" || isNear(part.h, spec.h)) &&
  (!wide || isNear(part.w, spec.w) || (spec.type === "text" && isNear(part.w, spec.w + ONCE_WIDER)));

const isPlain = (part: TWornPart, spec: TPlaced) =>
  !part.special && (spec.type !== "shape" || (!part.lines && (typeof spec.fill !== "string" || part.fill === spec.fill)));

const match = (page: TWornPage, spec: TPageSpec): TWornPart[] | null => {
  const left = [...page.parts];
  const found: TWornPart[] = [];
  for (const each of placed(spec)) {
    const at = left.findIndex((part) => sits(part, each, false) && isPlain(part, each));
    if (at < 0) return null;
    found.push(...left.splice(at, 1));
  }
  return found;
};

/** 표 자리에 읽은 글을 넣는다 */
const filled = (shell: TSlidePage, texts: ReadonlyMap<string, string>): TSlidePage => {
  const read = (value: unknown): unknown => {
    if (typeof value === "string") return texts.get(value) ?? value;
    if (Array.isArray(value)) return value.map(read);
    if (!value || typeof value !== "object") return value;
    // 견주기의 목록은 줄마다 하나다
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        key === "items" && typeof inner[0] === "string" ? (read(inner[0]) as string).split("\n") : read(inner),
      ]),
    );
  };
  return read(shell) as TSlidePage;
};

const textsIn = (shell: TPageSpec, parts: TWornPart[]): { texts: Map<string, string>; index?: number } | null => {
  const texts = new Map<string, string>();
  let index: number | undefined;
  const specs = placed(shell);
  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i];
    if (spec.type === "table") {
      parts[i].rows!.forEach((row, r) => row.forEach(({ lines }, c) => texts.set(token(`${r}:${c}`), textOf(lines))));
    } else if (spec.type === "text") {
      const said = textOf(parts[i].lines);
      const name = tokenIn(spec);
      if (name) texts.set(name, said);
      // 앱이 적은 번호를 사용자가 글로 바꿨으면 다시 그릴 수 없다
      else if (!/^\d+$/.test(said.trim())) return null;
      else if (wordsOf(spec) === String(PAGE_MARK + 1)) index = Number(said) - 1;
    }
  }
  return { texts, index };
};

export const readDeckPage = (page: TWornPage, look: TDeckLook, at: number): TReadPage | null => {
  for (const shell of shells(page)) {
    const drawn = drawShell(shell, look);
    if (page.bg !== drawn.background) continue;
    const parts = match(page, drawn);
    const read = parts && textsIn(drawn, parts);
    if (!parts || !read) continue;
    const index = read.index ?? at;
    const content = filled(shell, read.texts);
    if (!placed(drawPage(content, look, index)).every((spec, i) => sits(parts[i], spec, true))) continue;
    return isStacked(look)
      ? {
          content: kindOf(content),
          shell: { ...shell, kind: kindOf(content).kind } as TSlidePage,
          index,
          parts,
        }
      : { content, shell, index, parts };
  }
  return null;
};

export type TSpecTable = TPlaced & {
  sizePt: number;
  font: string;
  color: string;
  header: { fill: string; color: string; bold: boolean; sizePt: number };
  rows: (string | { text: string; bold?: boolean; color?: string })[][];
  colWidths: number[];
};
export type TSpecWords = TPlaced & { paragraphs: TSpecLine[] };
export type { TPlaced };
