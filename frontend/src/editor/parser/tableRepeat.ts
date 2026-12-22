/**
 * 표 블록의 「반복 시작 행」(#2479). 데이터 연결 창과 문서 그리기가 같은 값을 쓰게 한 곳에서 정한다.
 * 예전에는 값이 없으면 창이 지금 셀의 행을 화면에만 보여 주고, 문서는 숫자 값이 있을 때만 반복해
 * 창에는 「2 - 현재 셀」로 보이는데 문서의 데이터 칸은 비어 있었다.
 * 저장된 값이 숫자(또는 숫자 글)이고 표 안이면 그 행, 없으면 반복 자료(by)를 가리키는 데이터 칸이 처음 나오는 행.
 */
type Repeat = { by?: string; index?: unknown } | undefined;

const pointsTo = (cell: any, by: string) =>
  cell?.type === "data" &&
  Array.isArray(cell.dataText) &&
  cell.dataText.some((t: any) => t && typeof t === "object" && t.tag === "DATA" && String(t.location || "").startsWith(`${by}//`));

export const repeatRowIndex = (repeat: Repeat, table: any[][] | undefined): number | null => {
  const by = String(repeat?.by || "");
  if (!by || !Array.isArray(table)) return null;
  const raw = repeat?.index;
  const saved = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (Number.isInteger(saved) && saved >= 0 && saved < table.length) return saved;
  const found = table.findIndex((row) => Array.isArray(row) && row.some((cell) => pointsTo(cell, by)));
  return found >= 0 ? found : null;
};
