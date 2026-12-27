/** 시트 엔진(Univer)으로 하는 읽기·쓰기. 엔진과 함께 받는다(bookEngine.ts). */
import { IUndoRedoService, IUniverInstanceService, Univer } from "@univerjs/core";
import type { FUniver, TUniverCell } from "@univerjs/core/lib/facade";
import { cellValue, columnName, COLUMN_WIDTH, ROW_HEIGHT, TBookCell, TBookRange, TBookStyle } from "./book";
import type { TLook } from "components/samples/looks";
import { runSheetOps, TSheetDesk, TSheetOp } from "./sheetDraft";

type TWorkbook = ReturnType<FUniver["createWorkbook"]>;
type TWorksheet = ReturnType<TWorkbook["getActiveSheet"]>;

const NEW_SHEET = { rowCount: 100, columnCount: 20, defaultRowHeight: ROW_HEIGHT, defaultColumnWidth: COLUMN_WIDTH };
/** 셈한 결과가 이 글로 시작하면 셈이 되지 않은 것이다 */
const ERROR = /^#[A-Z/0]+[!?]?$/;
const ERRORS_SHOWN = 4;
const COMPUTE_WAIT = 3000;

/**
 * 여러 명령을 되돌리기 한 번으로 묶는다. 엔진의 묶기는 되돌릴 때도 처음 한 것부터 되돌려,
 * 칸을 끼워 넣고 그 자리에 쓴 것이 어긋난다. 그래서 명령마다 어디까지인지 적어 두었다가 되돌릴 차례를 거꾸로 놓는다.
 */
export const inOneUndo = async <T>(univer: Univer, unitID: string, work: () => Promise<T>): Promise<T> => {
  const service = univer.__getInjector().get(IUndoRedoService);
  // 되돌리기 차례는 초점이 있는 책의 것만 보인다.
  univer.__getInjector().get(IUniverInstanceService).focusUnit(unitID);
  const before = service.pitchTopUndoElement();
  const ends: number[] = [];
  /** 이 묶음. 첫 명령이 되돌릴 것을 남기면 생기고, 뒤 명령의 것은 그 끝에 붙는다. */
  const batch = () => {
    const top = service.pitchTopUndoElement();
    return top && top !== before && top.unitID === unitID ? top : null;
  };
  const batching = service.__tempBatchingUndoRedo(unitID);
  const watching = service.undoRedoStatus$.subscribe(() => {
    const end = batch()?.undoMutations.length ?? 0;
    if (end > (ends[ends.length - 1] ?? 0)) ends.push(end);
  });
  try {
    return await work();
  } finally {
    watching.unsubscribe();
    batching.dispose();
    const undos = batch()?.undoMutations;
    if (undos) undos.splice(0, undos.length, ...ends.map((end, at) => undos.slice(ends[at - 1] ?? 0, end)).reverse().flat());
  }
};

/** 고치던 칸을 마무리한다. */
export const endEditing = async (workbook: TWorkbook) => {
  if (workbook.isCellEditing()) await workbook.endEditingAsync(true);
};
/** 셈한 값이 칸에 들어가기를 기다린다. 너무 오래 걸리면 있는 대로 둔다. */
export const computed = (api: FUniver) => api.getFormula().onCalculationResultApplied(COMPUTE_WAIT).catch(() => undefined);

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
    computed: () => computed(api),
    open: (name) => {
      sheet = workbook.getSheetByName(name)?.activate() ?? workbook.insertSheet(name, { sheet: NEW_SHEET });
      used.set(sheet.getSheetId(), sheet);
    },
    rename: (name) => {
      if (sheet.getSheetName() !== name && !workbook.getSheetByName(name)) sheet.setName(name);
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
      const values: Record<number, Record<number, TUniverCell>> = {};
      let [rows, columns] = [0, 0];
      for (const { row, column, cell } of cells) {
        (values[row] = values[row] || {})[column] = { ...cell, ...(cell.s && { s: { ...(cell.s as TBookStyle) } }) } as TUniverCell;
        rows = Math.max(rows, row + 1);
        columns = Math.max(columns, column + 1);
      }
      makeRoom(rows, columns);
      const range = sheet.getRange(0, 0, rows, columns);
      // 엔진은 수식 없이 적은 칸의 수식을 지운다. 수식을 말하지 않은 칸은 있던 수식을 함께 적는다.
      if (cells.some(({ cell }) => cell.f === undefined)) {
        const now = range.getCellDataGrid();
        for (const { row, column, cell } of cells) {
          const { f, si } = now[row][column] ?? {};
          if (cell.f === undefined && (f || si)) Object.assign(values[row][column], { f, si });
        }
      }
      range.setValues(values);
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
    setRowHeight: (row, height) => void sheet.setRowHeightsForced(row, 1, height),
    hideGridlines: () => void sheet.setHiddenGridlines(true),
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

/** 명령을 차례대로 하고 셈이 끝나기를 기다린다. */
export const putOps = async (univer: Univer, api: FUniver, workbook: TWorkbook, ops: TSheetOp[], look?: TLook) => {
  await endEditing(workbook);
  const { desk, touched } = deskOf(api, workbook);
  const done = await inOneUndo(univer, workbook.getId(), () => runSheetOps(desk, ops, look));
  await computed(api);
  return { ...done, errors: errorsIn(touched()) };
};
