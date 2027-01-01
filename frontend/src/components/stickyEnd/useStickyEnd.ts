/**
 * 표가 상자보다 넓어 옆으로 넘길 때, 줄 끝의 실행 칸(수정·저장·자세히…)을 오른쪽에 붙여 둔다.
 * 붙이기는 표의 data-sticky-end와 stickyEnd.scss가 한다. 넘치지 않는 표는 아무것도 바뀌지 않는다.
 * 왼쪽에 남는 칸(sticky)은 표의 스타일이 붙이고, 여기서는 그 칸이 다른 칸을 가리는 동안만 data-sticky-start-edge를 단다.
 */
import { RefObject, useLayoutEffect } from "react";
import "./stickyEnd.scss";

/** 붙인 칸이 상자에서 차지해도 되는 몫. 휴대폰처럼 좁은 곳에서 내용을 가리지 않게 한다 */
const MAX_SHARE = 0.4;
/** stickyEnd.scss가 아는 칸 수 */
const MAX_COLUMNS = 4;

type TEndColumn = { type: string; stickyEnd?: boolean; sticky?: boolean };

const isAction = ({ type, stickyEnd }: TEndColumn) => stickyEnd || type === "button" || type === "rowEdit";

/** 줄 끝에서 이어지는 실행 칸의 수 */
export const actionColumnsAtEnd = (columns: TEndColumn[]): number => {
  const fromEnd = [...columns].reverse().findIndex((column) => !isAction(column));
  return fromEnd === -1 ? 0 : Math.min(fromEnd, MAX_COLUMNS);
};

/**
 * 끝에서부터 잰 칸 너비들 → 칸마다 오른쪽에서 떨어질 거리. 붙이지 않을 때는 null.
 * @param available 상자의 너비 @param content 표의 너비
 */
export const stickyOffsets = (widths: number[], available: number, content: number): number[] | null => {
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (!widths.length || content <= available || total > available * MAX_SHARE) return null;
  return widths.map((_, index) => widths.slice(0, index).reduce((sum, width) => sum + width, 0));
};

/** 붙인 칸이 지금 다른 칸을 가리고 있는가(끝까지 넘기지 않았는가). 소수점 너비 때문에 1px은 봐준다 */
export const coversCells = ({ scrollLeft, clientWidth, scrollWidth }: Pick<HTMLElement, "scrollLeft" | "clientWidth" | "scrollWidth">) =>
  scrollLeft + clientWidth < scrollWidth - 1;

const headCells = (table: HTMLTableElement) => Array.from(table.tHead?.rows[table.tHead.rows.length - 1]?.cells ?? []);

/** 왼쪽에 남는 칸이 지금 다른 칸을 가리고 있는가(제자리를 지나 넘겼는가). @param before 그 칸 앞에 있는 칸들의 너비 */
export const coversFromStart = (scrollLeft: number, before: number[]) =>
  scrollLeft > before.reduce((sum, width) => sum + width, 0) + 1;

const headWidths = (table: HTMLTableElement, count: number): number[] => {
  const cells = headCells(table);
  if (cells.length <= count) return []; // 휴대폰의 카드 보기에는 머리 줄이 없다
  return cells.slice(-count).reverse().map((cell) => cell.getBoundingClientRect().width);
};

/** 표를 감싼(옆으로 넘기는) 상자는 표의 부모다. */
const useStickyEnd = (tableRef: RefObject<HTMLTableElement>, columns: TEndColumn[]) => {
  const count = actionColumnsAtEnd(columns);
  const shape = columns.length;

  useLayoutEffect(() => {
    const table = tableRef.current;
    const box = table?.parentElement;
    if (!table || !box || !count) return;
    // 가리는 동안만 맨 왼쪽 붙인 칸에 경계를 긋는다
    const edge = () => {
      if (table.hasAttribute("data-sticky-end") && coversCells(box)) table.setAttribute("data-sticky-end-edge", String(count));
      else table.removeAttribute("data-sticky-end-edge");
    };
    const place = () => {
      const measure = () => stickyOffsets(headWidths(table, count), box.clientWidth, table.offsetWidth);
      const offsets = measure();
      if (!offsets) {
        table.removeAttribute("data-sticky-end");
        return edge();
      }
      table.setAttribute("data-sticky-end", offsets.map((_, index) => index + 1).join(" "));
      // 붙이면 선이 달라져 칸 너비도 조금 바뀐다. 붙인 모양으로 다시 잰다
      (measure() ?? offsets).forEach((offset, index) => table.style.setProperty(`--sticky-end-${index + 1}`, `${offset}px`));
      edge();
    };
    place();
    box.addEventListener("scroll", edge, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(box);
    observer?.observe(table);
    return () => {
      observer?.disconnect();
      box.removeEventListener("scroll", edge);
      table.removeAttribute("data-sticky-end");
      table.removeAttribute("data-sticky-end-edge");
    };
  }, [tableRef, count, shape]);

  const start = columns.findIndex(({ sticky }) => sticky);
  useLayoutEffect(() => {
    const table = tableRef.current;
    const box = table?.parentElement;
    if (!table || !box || start === -1) return;
    const edge = () => {
      const before = headCells(table).slice(0, start).map((cell) => cell.getBoundingClientRect().width);
      table.toggleAttribute("data-sticky-start-edge", coversFromStart(box.scrollLeft, before));
    };
    edge();
    box.addEventListener("scroll", edge, { passive: true });
    return () => {
      box.removeEventListener("scroll", edge);
      table.removeAttribute("data-sticky-start-edge");
    };
  }, [tableRef, start]);
};

export default useStickyEnd;
