/**
 * 답하지 않은 칸을 문서에서 뺀다: 「이름 | 값」 표에서 답이 없는 쌍을 빼고, 다 빠진 표는 그 위의 소제목과 함께 뺀다.
 * 자리가 없는 칸(만든 사람이 적은 글, 손으로 쓸 빈칸)은 그대로 둔다.
 */
import { readMark, TOutputMark } from "./marks";

/** 표와 바로 위의 소제목 */
const TABLE = /(^#{2,4}[^\n]*\n\s*)?(<table[\s\S]*?<\/table>)/gm;

const pairsOf = (row: HTMLTableRowElement) => {
  const cells = Array.from(row.cells);
  const isPaired = cells.length > 0 && cells.length % 2 === 0 && cells.every((cell, at) => cell.tagName === (at % 2 ? "TD" : "TH"));
  return isPaired ? cells.filter((_cell, at) => at % 2).map((value, at) => ({ name: cells[at * 2], value })) : [];
};

export const dropUnanswered = (content: string, isUnanswered: (mark: TOutputMark) => boolean): string =>
  content.replace(TABLE, (all, title = "", html: string) => {
    const table = new DOMParser().parseFromString(html, "text/html").querySelector("table");
    if (!table) return all;
    const isEmpty = (cell: HTMLTableCellElement) => {
      const marks = Array.from(cell.querySelectorAll("[data-output]")).map((one) => readMark(one.getAttribute("data-output") || ""));
      return marks.length > 0 && marks.every((mark) => !mark || isUnanswered(mark));
    };
    let dropped = false;
    for (const row of Array.from(table.rows)) {
      const pairs = pairsOf(row);
      const gone = pairs.filter(({ value }) => isEmpty(value));
      if (!gone.length) continue;
      dropped = true;
      if (gone.length === pairs.length) {
        row.remove();
        continue;
      }
      // 남은 값이 빠진 쌍의 자리까지 쓴다
      const last = pairs.filter((pair) => !gone.includes(pair)).pop()!.value;
      last.colSpan += gone.reduce((sum, { name, value }) => sum + name.colSpan + value.colSpan, 0);
      last.removeAttribute("colwidth");
      gone.forEach(({ name, value }) => [name, value].forEach((cell) => cell.remove()));
    }
    if (!dropped) return all;
    return table.rows.length ? title + table.outerHTML : "";
  });
