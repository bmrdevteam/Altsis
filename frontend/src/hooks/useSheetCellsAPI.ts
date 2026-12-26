/**
 * @file 활동 기록 시트의 여러 칸 저장 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import { afterRowWrite } from "pages/boards/schoolTodosCache";
import { TSheetCellChange, TSheetCellSaveResult } from "types/altSheet";

export default function useSheetCellsAPI() {
  const database = useDatabase();

  /** 시트에서 바꾼 칸들을 한 번에 저장한다. 못 넣은 칸이 있어도 나머지는 저장된다. */
  const UAltSheetCells = afterRowWrite(
    async (form: string, changes: TSheetCellChange[]): Promise<TSheetCellSaveResult> =>
      database.U({ location: "alt-sheet-rows/cells", data: { form, changes } })
  );

  return { UAltSheetCells };
}
