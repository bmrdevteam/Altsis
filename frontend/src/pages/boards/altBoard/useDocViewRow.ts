import { useEffect } from "react";
import { TAltSheetRow } from "types/altSheet";
import { docNeighborIds } from "./sheetRowFields";

type TRowLoader = {
  isFullRow: (id: string) => boolean;
  loadFullRows: (ids: string[]) => Promise<unknown>;
};

/**
 * 문서 보기에서 지금 보는 행. 목록은 칸 없이 받으므로 지금 문서와 앞뒤 문서만 본문까지 받고,
 * 본문이 아직 안 온 행은 null로 돌려준다(덜 받은 행을 보여 주거나 편집·저장하지 않게).
 * 문서 보기가 아니면 목록의 행을 그대로 돌려준다.
 */
export const useDocViewRow = (
  rows: TAltSheetRow[],
  index: number,
  active: boolean,
  { isFullRow, loadFullRows }: TRowLoader
): TAltSheetRow | null => {
  const wantedIds = active ? docNeighborIds(rows, index).join(",") : "";
  useEffect(() => {
    if (wantedIds) void loadFullRows(wantedIds.split(","));
  }, [wantedIds, loadFullRows]);
  const row = rows[index] ?? null;
  if (!active || !row) return row;
  return isFullRow(String(row._id)) ? row : null;
};
