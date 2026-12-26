import { useCallback, useEffect, useMemo, useState } from "react";

/** 열 너비: 끌어서 바꾸고 이 기기에 남긴다. 바꾸지 않은 열은 종류에 맞는 너비이고, 글 열이 남는 자리를 나눠 갖는다. */
export type ArchiveColumn = { key: string; text: string; kind: "name" | "no" | "text" | "number" | "select" | "file" };
type Widths = Record<string, number>;

export const MIN_WIDTH = 56;
const MAX_WIDTH = 900;
const NARROW = 640;
const DEFAULTS: Record<ArchiveColumn["kind"], [wide: number, narrow: number]> = {
  no: [56, 56],
  name: [112, 88],
  text: [240, 240],
  number: [84, 76],
  select: [108, 100],
  file: [200, 170],
};

export const clampWidth = (width: number) => Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(width)));

/** 열 이름이 잘리지 않는 너비(글자마다 대략 한글 한 자) */
const headWidth = (text: string) => Math.min(200, text.length * 14 + 36);

/**
 * 그릴 너비. room은 표가 놓인 자리의 너비(모르면 0), extra는 너비를 바꾸지 않는 열(줄 단추)의 몫이다.
 * 글 열을 하나도 바꾸지 않았으면 자리를 꽉 채우고, 모자라면 가로로 민다.
 */
export const layoutWidths = (columns: ArchiveColumn[], saved: Widths, room: number, extra: number): Widths => {
  const at = room && room < NARROW ? 1 : 0;
  const widths: Widths = {};
  for (const { key, text, kind } of columns) widths[key] = saved[key] ?? Math.max(DEFAULTS[kind][at], headWidth(text));
  const free = columns.filter((one) => one.kind === "text" && saved[one.key] === undefined);
  const left = room - extra - columns.reduce((sum, one) => sum + widths[one.key], 0);
  if (left > 0) for (const { key } of free) widths[key] += Math.floor(left / free.length);
  return widths;
};

const load = (storageKey: string): Widths => {
  try {
    const raw = JSON.parse(localStorage.getItem(`${storageKey}.widths`) ?? "{}");
    return Object.fromEntries(Object.entries(raw).filter(([, width]) => Number.isFinite(width))) as Widths;
  } catch {
    return {};
  }
};

export default function useColumnWidths(columns: ArchiveColumn[], storageKey: string, extra: number) {
  const [saved, setSaved] = useState<Widths>(() => load(storageKey));
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [room, setRoom] = useState(0);

  useEffect(() => setSaved(load(storageKey)), [storageKey]);
  useEffect(() => {
    if (!box) return;
    const measure = () => setRoom(box.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const widths = useMemo(() => layoutWidths(columns, saved, room, extra), [columns, saved, room, extra]);

  /** 너비를 바꾼다. keep이 아니면(끄는 동안) 기기에 적지 않는다. */
  const setWidth = useCallback(
    (key: string, width: number, keep: boolean) =>
      setSaved((prev) => {
        const next = { ...prev, [key]: clampWidth(width) };
        if (keep) {
          try {
            localStorage.setItem(`${storageKey}.widths`, JSON.stringify(next));
          } catch {
            /* 저장 공간을 쓸 수 없으면 이 화면에서만 바뀐다. */
          }
        }
        return next;
      }),
    [storageKey]
  );

  return { widths, setWidth, boxRef: setBox };
}
