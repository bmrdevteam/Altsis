/** 연 시트의 모양만 바꾼다. 엔진과 함께 받는다(bookEngine.ts). */
import { IUndoRedoService, IUniverInstanceService, Univer } from "@univerjs/core";
import type { FUniver } from "@univerjs/core/lib/facade";
import { SetRangeValuesUndoMutationFactory } from "@univerjs/preset-sheets-core";
import type { TBookStyle } from "./book";
import { endEditing } from "./sheetDesk";

/** 시트 하나에서 모양을 바꿀 칸들. top은 첫 줄의 높이 */
export type TRestyledSheet = { id: string; cells: { row: number; column: number; style: TBookStyle }[]; top?: number };
type TWorkbook = ReturnType<FUniver["createWorkbook"]>;
type TStep = { id: string; params: object };

const SET_CELLS = "sheet.mutation.set-range-values";
const SET_HEIGHT = "sheet.mutation.set-worksheet-row-height";

/**
 * 값과 수식은 그대로 두고 모양만 바꾼다(되돌리기 한 번).
 * 엔진의 「칸에 쓰기」 명령은 쓴 줄의 높이를 내용에 맞춰 다시 재서 낮춰 둔 빈 줄이 높아진다. 그래서 그 안쪽의 한 단계를 바로 부른다.
 */
export const restyle = async (univer: Univer, api: FUniver, workbook: TWorkbook, sheets: TRestyledSheet[]) => {
  await endEditing(workbook);
  const injector = univer.__getInjector();
  const unitID = workbook.getId();
  const [redo, undo]: TStep[][] = [[], []];
  for (const { id, cells, top } of sheets) {
    const sheet = workbook.getSheets().find((each) => each.getSheetId() === id);
    if (!sheet) continue;
    const at = { unitId: unitID, subUnitId: id };
    if (cells.length) {
      const cellValue: Record<number, Record<number, { s: TBookStyle }>> = {};
      cells.forEach(({ row, column, style }) => ((cellValue[row] = cellValue[row] ?? {})[column] = { s: style }));
      redo.push({ id: SET_CELLS, params: { ...at, cellValue } });
      undo.push({ id: SET_CELLS, params: SetRangeValuesUndoMutationFactory(injector, { ...at, cellValue }) });
    }
    if (top !== undefined) {
      const row = { ...at, ranges: [{ startRow: 0, endRow: 0, startColumn: 0, endColumn: sheet.getMaxColumns() - 1 }] };
      redo.push({ id: SET_HEIGHT, params: { ...row, rowHeight: top } });
      undo.push({ id: SET_HEIGHT, params: { ...row, rowHeight: sheet.getRowHeight(0) } });
    }
  }
  redo.forEach(({ id, params }) => api.syncExecuteCommand(id, params));
  // 되돌리기 차례는 초점이 있는 책의 것만 보인다.
  injector.get(IUniverInstanceService).focusUnit(unitID);
  if (redo.length) injector.get(IUndoRedoService).pushUndoRedo({ unitID, undoMutations: undo, redoMutations: redo });
};
