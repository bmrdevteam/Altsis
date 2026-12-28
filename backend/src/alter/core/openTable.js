/**
 * 문서 카드 없이 답에 바로 보인 표. 다음 말은 흔히 그 표를 고치는 말이다. No domain imports.
 * 2026-12-28 chain1: 「체육대회는 하루 당겨서 5월 14일로 하자. 이걸로 안내문 써 줘」를 캘린더 일정 옮기기로 보아 계획 카드로 한 턴을 쓰고 「일정을
 * 찾지 못했다」고 했다(ch-12d). 「성취기준 번호도 넣어 줘」에는 앞 표의 난이도 열이 말없이 사라졌다(ch-21c).
 */
import { settledNote } from "./editCare.js";

const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.replace(/[*_`]/g, "").trim());
const RULE = /^\s*\|?\s*:?-{2,}/;
const MIN_ROWS = 2;

/** 마지막 답에 있는 첫 표의 열 이름과 행 수. 없으면 null. @returns {{ columns: string[], rows: number }|null} */
export const openTable = (history) => {
  const last = (Array.isArray(history) ? history : []).filter((row) => row?.role === "assistant").pop();
  const lines = String(last?.content || "").split("\n");
  const at = lines.findIndex((line, i) => line.includes("|") && RULE.test(lines[i + 1] || ""));
  if (at < 0) return null;
  const end = lines.findIndex((line, i) => i > at + 1 && !line.trim().startsWith("|"));
  const rows = (end < 0 ? lines.length : end) - at - 2;
  const columns = cellsOf(lines[at]).filter(Boolean).slice(0, 10).map((name) => name.slice(0, 20)); // 긴 글이 안내에 섞이지 않게
  return rows >= MIN_ROWS && columns.length > 1 ? { columns, rows } : null;
};

/** 턴 앞 한 줄: 앞 표를 고칠 때 남길 열. */
export const openTableNote = (history) => {
  const table = openTable(history);
  return table
    ? `앞 답의 표는 열이 ${table.columns.join(" · ")}이고 ${table.rows}행입니다. 그 표를 고치거나 더하는 말이면 빼라고 하지 않은 열과 행을 모두 남긴 표 하나로 다시 쓰고, 바뀐 값에 딸린 요일·합계·설명도 함께 맞추세요. 그 표로 다른 글을 만들 때도 바뀐 값을 쓰세요.${settledNote(table.columns)}`
    : "";
};

/** 계획 호출에 주는 사실(agent/agentPlan.js). */
export const OPEN_TABLE_LINE =
  "앞 답에는 Alter가 정리한 표가 있습니다. 날짜·수·항목을 바꾸라는 말은 그 표의 값을 바꾸라는 말이지 캘린더나 활동에 저장된 것을 고치라는 말이 아닙니다. 그 표로 문서를 써 달라고 하면 문서 쓰기 한 단계입니다. 일정·활동·글로 저장하라고 따로 말했을 때만 그 단계를 더하세요.";
