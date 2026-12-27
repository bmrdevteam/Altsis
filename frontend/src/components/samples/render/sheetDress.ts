/**
 * 이미 만든 시트의 스타일을 갈아입힌다. 칸마다 앞 스타일의 어느 구실(제목·머리 줄·합계…)인지 알아보고,
 * 앞 스타일이 정한 값만 다음 스타일의 값으로 바꾼다. 값과 수식, 사용자가 고른 색과 줄, 맞춤과 표시 형식은 그대로 둔다.
 */
import { styleOf, TBook, TBookCell, TBookLine, TBookSheet, TBookStyle } from "components/sheetBook/book";
import type { TRestyledSheet } from "components/sheetBook/sheetRestyle";
import type { TLook } from "../looks";
import { sheetRoles, stripeColor, stripeOf, topHeight } from "./sheet";

type TRoles = ReturnType<typeof sheetRoles>;
type TRole = keyof TRoles;
type TChange = { from: TLook; to: TLook };
type TDressedSheet = TRestyledSheet;
type TDressedCell = TDressedSheet["cells"][number];

/** 엑셀 파일로 저장하면 글꼴을 정하지 않은 칸에 적히는 이름 */
const PLAIN_FONT = "맑은 고딕";
const SIDES = ["t", "r", "b", "l"] as const;
const PARTS = ["fs", "bl", "ff", "cl", "bg", ...SIDES] as const;
type TPart = (typeof PARTS)[number];
/** 구실을 가르는 데 얼마나 뚜렷한가 */
const WEIGHT: Partial<Record<TPart, number>> = { fs: 3, cl: 2, bg: 2 };

const isSide = (part: TPart): part is (typeof SIDES)[number] => (SIDES as readonly string[]).includes(part);
const lineKey = (line?: TBookLine | null) => (line?.s ? `${line.s} ${line.cl?.rgb?.toLowerCase()}` : "");
/** 견줄 수 있는 글로 */
const keyOf = (style: TBookStyle, part: TPart): string => {
  if (isSide(part)) return lineKey(style.bd?.[part]);
  if (part === "cl" || part === "bg") return style[part]?.rgb?.toLowerCase() ?? "";
  if (part === "ff") return style.ff ?? PLAIN_FONT;
  return String(style[part] ?? 0);
};

const colorOf = (style: TBookStyle) => [keyOf(style, "cl"), keyOf(style, "bg")];
/** 색이 하나도 같지 않으면 견본의 칸이 아니다 */
const isLike = (style: TBookStyle, role: TBookStyle) => {
  const [[ink, back], [roleInk, roleBack]] = [colorOf(style), colorOf(role)];
  return (!!ink && ink === roleInk) || (!!back && back === roleBack);
};
const roleOf = (style: TBookStyle, roles: TRoles): TRole | null => {
  const scores = (Object.keys(roles) as TRole[])
    .filter((role) => isLike(style, roles[role]))
    .map(
      (role) =>
        [PARTS.reduce((sum, part) => sum + (keyOf(style, part) === keyOf(roles[role], part) ? (WEIGHT[part] ?? 1) : 0), 0), role] as const,
    );
  if (!scores.length) return null;
  return scores.reduce((best, next) => (next[0] > best[0] ? next : best))[1];
};

const swap = (style: TBookStyle, was: TBookStyle, next: TBookStyle): TBookStyle => {
  const dressed = { ...style, bd: { ...style.bd } } as TBookStyle & {
    bd: NonNullable<TBookStyle["bd"]>;
  };
  PARTS.forEach((part) => {
    if (keyOf(style, part) !== keyOf(was, part)) return;
    if (isSide(part)) dressed.bd[part] = next.bd?.[part] ?? null;
    else if (part === "fs") dressed.fs = next.fs ?? style.fs;
    else if (part === "bl") dressed.bl = next.bl ?? 0;
    else Object.assign(dressed, { [part]: next[part] ?? null });
  });
  return dressed;
};

const isEmpty = (cell?: TBookCell | null) => !cell || (!cell.f && !cell.p && (cell.v === undefined || cell.v === null || cell.v === ""));
type TSpot = { row: number; column: number; style: TBookStyle; role: TRole };

const spotsOf = (book: TBook, sheet: TBookSheet, roles: TRoles): TSpot[] =>
  Object.entries(sheet.cellData).flatMap(([row, line]) =>
    Object.entries(line ?? {}).flatMap(([column, cell]) => {
      const style = styleOf(book, cell);
      const role = style && roleOf(style, roles);
      return style && role ? [{ row: Number(row), column: Number(column), style, role }] : [];
    }),
  );

/** 제목 위의 빈 줄. 띠를 그리거나 지운다 */
type TTop = { row: number; columns: number[] };
const topOf = (sheet: TBookSheet, spots: TSpot[]): TTop | null => {
  const titles = spots.filter(({ role }) => role === "title");
  const row = Math.min(...titles.map((spot) => spot.row)) - 1;
  const columns = titles.filter((spot) => spot.row === row + 1).map(({ column }) => column);
  return titles.length && row >= 0 && columns.every((column) => isEmpty(sheet.cellData[row]?.[column])) ? { row, columns } : null;
};
const dressTop = (book: TBook, sheet: TBookSheet, { row, columns }: TTop, { from, to }: TChange): Pick<TDressedSheet, "cells" | "top"> => {
  const right = Math.max(...columns);
  const [was, next] = [stripeOf(from), stripeOf(to)];
  const cells = columns.flatMap((column): TDressedCell[] => {
    const style = styleOf(book, sheet.cellData[row]?.[column]) ?? {};
    if ((!was && !next) || style.bg?.rgb?.toLowerCase() !== (was && stripeColor(was, column, right))) return [];
    return [
      {
        row,
        column,
        style: {
          ...style,
          bg: next ? { rgb: stripeColor(next, column, right) } : null,
        },
      },
    ];
  });
  const height = sheet.rowData?.[row]?.h;
  return {
    cells,
    ...(row === 0 && height !== undefined && Math.abs(height - topHeight(from)) < 1 && { top: topHeight(to) }),
  };
};

/** 갈아입히면 바뀌는 칸들 */
export const dressedCells = (book: TBook, from: TLook, to: TLook): TDressedSheet[] => {
  const [was, next] = [sheetRoles(from), sheetRoles(to)];
  return book.sheetOrder.flatMap((id) => {
    const sheet = book.sheets[id];
    if (!sheet) return [];
    const spots = spotsOf(book, sheet, was);
    const heads = Array.from(new Set(spots.filter(({ role }) => role === "head").map(({ row }) => row)));
    /** 머리 줄에서 몇 번째 줄인지로 짝·홀을 가른다(줄을 끼우거나 지운 뒤에도 맞는다) */
    const striped = (row: number) => ((row - Math.max(-1, ...heads.filter((head) => head < row)) - 1) % 2 ? next.odd : next.even);
    const band = topOf(sheet, spots);
    const top = band ? dressTop(book, sheet, band, { from, to }) : { cells: [] };
    const cells = spots
      .filter(({ row }) => row !== band?.row)
      .map(({ row, column, style, role }) => ({
        row,
        column,
        style: swap(style, was[role], role === "even" || role === "odd" ? striped(row) : next[role]),
      }));
    return [{ id, ...top, cells: [...top.cells, ...cells] }];
  });
};

/** 갈아입힌 책. 받은 책은 그대로 둔다 */
export const dressBook = (book: TBook, from: TLook, to: TLook): TBook => {
  const sheets = { ...book.sheets };
  dressedCells(book, from, to).forEach(({ id, cells, top }) => {
    const sheet = sheets[id];
    const cellData = { ...sheet.cellData };
    const touched = new Set<number>();
    cells.forEach(({ row, column, style }) => {
      if (!touched.has(row)) cellData[row] = { ...cellData[row] };
      touched.add(row);
      cellData[row][column] = { ...cellData[row][column], s: style };
    });
    sheets[id] = {
      ...sheet,
      cellData,
      ...(top !== undefined && {
        rowData: { ...sheet.rowData, 0: { ...sheet.rowData[0], h: top } },
      }),
    };
  });
  return { ...book, sheets };
};
