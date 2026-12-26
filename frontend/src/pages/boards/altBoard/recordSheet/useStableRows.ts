import { useRef } from "react";
import { TAltSheetRow } from "types/altSheet";

/**
 * 시트에서 칸을 고치는 동안 행의 자리를 지킨다.
 * 정렬·필터에 쓰는 칸을 고치면 그 행이 곧바로 다른 자리로 가거나 사라져, 이어서 고칠 수 없었다.
 * 정렬·필터를 바꾸거나 응답이 늘고 줄면 그때 순서를 새로 정한다.
 *
 * @param rows 정렬·필터를 거친 행
 * @param all 거르기 전 모든 행
 * @param orderKey 정렬·필터 조건이 바뀌면 달라지는 글
 */
export const useStableRows = (
  rows: TAltSheetRow[],
  all: TAltSheetRow[],
  orderKey: string,
  active: boolean
): TAltSheetRow[] => {
  const kept = useRef<{ key: string; ids: string[]; rows: TAltSheetRow[]; all: TAltSheetRow[] } | null>(null);
  if (!active) {
    kept.current = null;
    return rows;
  }
  const last = kept.current;
  const key = `${orderKey}|${all.length}|${all[0]?._id ?? ""}|${all[all.length - 1]?._id ?? ""}`;
  if (!last || last.key !== key) {
    kept.current = { key, ids: rows.map((row) => String(row._id)), rows, all };
    return rows;
  }
  if (last.all === all) return last.rows;
  const byId = new Map(all.map((row) => [String(row._id), row]));
  const next = last.ids.map((id) => byId.get(id)).filter((row): row is TAltSheetRow => !!row);
  kept.current = { ...last, rows: next, all };
  return next;
};
