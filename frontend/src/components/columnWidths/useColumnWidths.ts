/**
 * 머리글의 막대를 끌어 표 칸의 너비를 바꾼다. 정한 너비는 이 기기에 남아, 같은 이름의 칸이 있는 표에 다시 쓰인다.
 * 끄는 동안에는 표를 다시 그리지 않고 col의 너비만 바꾼다(줄마다 입력 칸이 많은 표도 손가락을 따라온다).
 */
import { KeyboardEvent, PointerEvent, useLayoutEffect, useRef, useState } from "react";
import {
  TColumnSize,
  TSavedWidths,
  layoutColumns,
  parseSavedWidths,
  resizeColumn,
} from "./columnWidths";

const KEY_STEP = 16;

const read = (storageKey: string): TSavedWidths => {
  try {
    return parseSavedWidths(localStorage.getItem(storageKey));
  } catch {
    // 저장소를 막은 브라우저
    return {};
  }
};

const write = (storageKey: string, saved: TSavedWidths) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch (err) {
    console.warn("Failed to store column widths:", err);
  }
};

const sum = (widths: number[]) => widths.reduce((total, width) => total + width, 0);

type TDrag = { index: number; startX: number; startWidth: number; saved: TSavedWidths };

const useColumnWidths = (storageKey: string | undefined, columns: TColumnSize[]) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const drag = useRef<TDrag | null>(null);
  const [available, setAvailable] = useState(0);
  const [saved, setSaved] = useState<TSavedWidths>(() => (storageKey ? read(storageKey) : {}));

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!storageKey || !container) return;
    const measure = () => setAvailable(container.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [storageKey]);

  const widths = layoutColumns(columns, saved, available);

  const save = (next: TSavedWidths) => {
    setSaved(next);
    if (storageKey) write(storageKey, next);
  };

  /** 다시 그리지 않고 지금 표에 너비를 입힌다 */
  const paint = (next: TSavedWidths) => {
    const table = tableRef.current;
    if (!table) return;
    const painted = layoutColumns(columns, next, available);
    table.style.width = `${sum(painted)}px`;
    table.querySelectorAll<HTMLElement>(":scope > colgroup > col").forEach((col, index) => {
      col.style.width = `${painted[index]}px`;
    });
  };

  const reset = (index: number) => {
    const { key } = columns[index];
    if (key === undefined) return;
    const { [key]: _removed, ...rest } = saved;
    save(rest);
  };

  /** index번째 칸의 막대에 줄 것들 */
  const gripProps = (index: number) => ({
    role: "separator",
    tabIndex: 0,
    "aria-orientation": "vertical" as const,
    "aria-valuenow": widths[index],
    onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(), // 머리글을 누르면 정렬된다
    onDoubleClick: () => reset(index),
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.style.setProperty("--table-height", `${tableRef.current?.offsetHeight ?? 0}px`);
      e.currentTarget.dataset.dragging = "";
      drag.current = { index, startX: e.clientX, startWidth: widths[index], saved };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const now = drag.current;
      if (!now || now.index !== index || e.clientX === now.startX) return;
      now.saved = resizeColumn(columns, saved, widths, index, now.startWidth + e.clientX - now.startX);
      paint(now.saved);
    },
    // 손을 떼거나 끊겨도(전화가 오는 등) 여기로 온다
    onLostPointerCapture: (e: PointerEvent<HTMLElement>) => {
      delete e.currentTarget.dataset.dragging;
      const now = drag.current;
      drag.current = null;
      if (now && now.saved !== saved) save(now.saved);
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const step = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[e.key];
      if (!step) return;
      e.preventDefault();
      save(resizeColumn(columns, saved, widths, index, widths[index] + step));
    },
  });

  return { containerRef, tableRef, widths, total: sum(widths), gripProps };
};

export default useColumnWidths;
