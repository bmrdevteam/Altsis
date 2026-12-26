/** 시트 엔진(Univer)으로 하는 읽기·쓰기. 엔진과 함께 받는다(bookEngine.ts). */
import { ICellData, IStyleData, IUndoRedoItem, IUndoRedoService, Univer } from "@univerjs/core";
import type { FUniver } from "@univerjs/core/lib/facade";
import { cellValue, columnName, COLUMN_WIDTH, ROW_HEIGHT, TBookCell, TBookRange, TBookStyle } from "./book";
import type { TSheetDesk } from "./sheetDraft";

type TWorkbook = ReturnType<FUniver["createWorkbook"]>;
type TWorksheet = ReturnType<TWorkbook["getActiveSheet"]>;

const NEW_SHEET = { rowCount: 100, columnCount: 20, defaultRowHeight: ROW_HEIGHT, defaultColumnWidth: COLUMN_WIDTH };
/** 셈한 결과가 이 글로 시작하면 셈이 되지 않은 것이다 */
const ERROR = /^#[A-Z/0]+[!?]?$/;
const ERRORS_SHOWN = 4;

/**
 * 여러 명령을 되돌리기 한 번으로 묶는다. 엔진의 묶기(__tempBatchingUndoRedo)는 되돌릴 때도 처음 한 것부터 되돌려,
 * 칸을 끼워 넣고 그 자리에 쓴 것이 어긋난다. 그래서 모아 두었다가 되돌릴 일은 거꾸로 이어 하나로 넣는다.
 */
export const inOneUndo = async <T>(univer: Univer, unitID: string, work: () => Promise<T>): Promise<T> => {
  const service = univer.__getInjector().get(IUndoRedoService);
  const items: IUndoRedoItem[] = [];
  const push = service.pushUndoRedo;
  service.pushUndoRedo = (item) => void items.push(item);
  try {
    return await work();
  } finally {
    service.pushUndoRedo = push;
    if (items.length) {
      service.pushUndoRedo({
        unitID,
        undoMutations: [...items].reverse().flatMap(({ undoMutations }) => undoMutations),
        redoMutations: items.flatMap(({ redoMutations }) => redoMutations),
      });
    }
  }
};

export const deskOf = (api: FUniver, workbook: TWorkbook) => {
  let sheet = workbook.getActiveSheet();
  const used = new Map<string, TWorksheet>([[sheet.getSheetId(), sheet]]);
  const rangeIn = ({ startRow, startColumn, endRow, endColumn }: TBookRange) =>
    sheet.getRange(startRow, startColumn, endRow - startRow + 1, endColumn - startColumn + 1);
  /** 쓸 자리가 시트 밖이면 시트를 늘린다. */
  const makeRoom = (rows: number, columns: number) => {
    if (rows > sheet.getMaxRows()) sheet.setRowCount(rows + 20);
    if (columns > sheet.getMaxColumns()) sheet.setColumnCount(columns + 5);
  };

  const desk: TSheetDesk = {
    open: (name) => {
      sheet = workbook.getSheetByName(name)?.activate() ?? workbook.insertSheet(name, { sheet: NEW_SHEET });
      used.set(sheet.getSheetId(), sheet);
    },
    read: (range) => {
      makeRoom(range.endRow + 1, range.endColumn + 1);
      const found = rangeIn(range);
      const formulas = found.getFormulas();
      return found.getCellDataGrid().map((row, r) => row.map((cell, c) => ({ cell: (cell as TBookCell | null) ?? null, formula: formulas[r][c] })));
    },
    styleAt: (row, column) => {
      const style = sheet.getRange(row, column).getCellStyleData("cell") as TBookStyle | null | undefined;
      return style && Object.keys(style).length ? style : null;
    },
    write: (cells) => {
      if (!cells.length) return;
      const values: Record<number, Record<number, ICellData>> = {};
      let [rows, columns] = [0, 0];
      for (const { row, column, cell } of cells) {
        (values[row] = values[row] || {})[column] = { ...cell, ...(cell.s && { s: { ...(cell.s as IStyleData) } }) } as ICellData;
        rows = Math.max(rows, row + 1);
        columns = Math.max(columns, column + 1);
      }
      makeRoom(rows, columns);
      sheet.getRange(0, 0, rows, columns).setValues(values);
    },
    merges: () => sheet.getMergedRanges().map((range) => range.getRange()),
    merge: async (range) => {
      makeRoom(range.endRow + 1, range.endColumn + 1);
      // 범위의 merge()는 끝나기를 기다릴 수 없어 되돌리기 묶음에서 빠질 수 있다.
      await api.executeCommand("sheet.command.add-worksheet-merge", {
        unitId: workbook.getId(),
        subUnitId: sheet.getSheetId(),
        selections: [range],
        defaultMerge: true,
      });
    },
    columnWidth: (column) => sheet.getColumnWidth(column),
    setColumnWidth: (column, width) => void sheet.setColumnWidth(column, width),
    freeze: (rows, columns) => {
      if (!rows && !columns) sheet.cancelFreeze();
      else sheet.setFreeze({ startRow: rows || -1, ySplit: rows, startColumn: columns || -1, xSplit: columns });
    },
    insertRows: (at, count) => {
      makeRoom(at + 1, 1);
      sheet.insertRowsBefore(at, count);
    },
    deleteRows: (at, count) => void sheet.deleteRows(at, count),
    insertColumns: (at, count) => {
      makeRoom(1, at + 1);
      sheet.insertColumnsBefore(at, count);
    },
    deleteColumns: (at, count) => void sheet.deleteColumns(at, count),
  };
  return { desk, touched: () => Array.from(used.values()) };
};

/** 셈이 되지 않는 칸 몇 개. 시트가 여럿이면 시트 이름을 붙인다. */
export const errorsIn = (sheets: TWorksheet[]): string[] => {
  const found: string[] = [];
  for (const sheet of sheets) {
    const range = sheet.getDataRange();
    const formulas = range.getFormulas();
    range.getCellDataGrid().forEach((row, r) =>
      row.forEach((cell, c) => {
        const value = formulas[r][c] ? String(cellValue(cell as TBookCell | null) ?? "") : "";
        if (ERROR.test(value) && found.length < ERRORS_SHOWN) {
          found.push(`${sheets.length > 1 ? `${sheet.getSheetName()} ` : ""}${columnName(range.getColumn() + c)}${range.getRow() + r + 1} ${value}`);
        }
      })
    );
  }
  return found;
};
