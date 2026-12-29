import { parseWeekday } from "utils/weekday";

type Cell = { type?: string; data?: { text?: string }; timeRangeStart?: string; timeRangeEnd?: string };
type Block = { type?: string; data?: { table?: Cell[][] } };

/**
 * 시간표 양식에서 요일이나 시간을 읽을 수 없는 자리. 수업이 들어갈 칸(체크박스)이 있는 열과 줄만 본다.
 * 칸의 요일은 첫 줄의 글, 시간은 그 칸이나 줄의 첫 칸에서 온다(editor/parser/blocks/ParsedTableBlock.tsx).
 * 읽을 수 없으면 그 칸의 수업이 출석부와 캘린더에 나오지 않는다.
 */
export const timetableFormGaps = (blocks: Block[] | undefined): { days: string[]; rows: number[] } => {
  const days = new Set<string>();
  const rows = new Set<number>();
  for (const block of blocks || []) {
    const table = block?.type === "table" ? block.data?.table || [] : [];
    table.forEach((row, rowIndex) =>
      row.forEach((cell, colIndex) => {
        if (cell?.type !== "checkbox") return;
        const head = String(table[0]?.[colIndex]?.data?.text || "").replace(/<[^>]*>/g, "").trim();
        if (parseWeekday(head) === null) days.add(head || String(colIndex + 1));
        if (!(cell.timeRangeStart ?? row[0]?.timeRangeStart) || !(cell.timeRangeEnd ?? row[0]?.timeRangeEnd)) rows.add(rowIndex + 1);
      })
    );
  }
  return { days: Array.from(days), rows: Array.from(rows) };
};
