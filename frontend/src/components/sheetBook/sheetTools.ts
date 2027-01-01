/** 도구 줄이 시트 엔진(Univer)에 시키는 일과, 도구 줄이 보는 지금 상태. 엔진과 함께 받는다(bookEngine.ts). */
import { ICommandService, IUndoRedoService, IUniverInstanceService, Univer } from "@univerjs/core";
import type { FUniver } from "@univerjs/core/lib/facade";
import { IEditorBridgeService, ILayoutService } from "@univerjs/preset-sheets-core";
import { ISheetDrawingService } from "@univerjs/preset-sheets-drawing";
import { TBookPrint, TBookRange, TConditionRule, WRAP } from "./book";
import { cellTools } from "./cellTools";
import { chartTools } from "./chartTools";
import { rereadMovedCell } from "./movedCells";
import { ownStyle } from "./ownStyle";
import { sortedPart, tableAround, TSortCell, withoutEmptyEdges } from "./sortTable";
import { DEFAULT_FONT_NAME } from "./xlsxStyles";

type TWorkbook = ReturnType<FUniver["createWorkbook"]>;

/** 도구 줄이 보는 것: 고른 첫 칸의 모양과 시트의 상태 */
export type TSheetState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  font: string;
  size: number;
  ink?: string;
  fill?: string;
  /** 1 왼쪽, 2 가운데, 3 오른쪽. 정하지 않았으면 0 */
  align: number;
  wrap: boolean;
  merged: boolean;
  /** 표시 형식. 일반이면 빈 글 */
  pattern: string;
  painting: boolean;
  gridlines: boolean;
  frozen: boolean;
  /** 이 시트에 필터가 있는가 */
  filtered: boolean;
  /** 고른 칸에 있는 것 */
  linked: boolean;
  noted: boolean;
  validated: boolean;
  print: TBookPrint;
  /** 고른 차트의 번호. 없으면 null */
  chart: string | null;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
};
export type TBorder = "all" | "outside" | "inside" | "top" | "bottom" | "left" | "right" | "none";
export type TFreeze = "row" | "column" | "here" | "off";
export type TFunction = "SUM" | "AVERAGE" | "COUNT" | "MAX" | "MIN";

const DEFAULT_SIZE = 11;
const LINE_COLOR = "#000000";
const CMD = "sheet.command.";

export const sheetTools = (univer: Univer, api: FUniver, workbook: TWorkbook, onPrint: () => void) => {
  const injector = univer.__getInjector();
  const commands = injector.get(ICommandService);
  let [undoCount, redoCount] = [0, 0];
  let painting = false;

  const sheet = () => workbook.getActiveSheet();
  const active = () => workbook.getActiveRange();

  /** 고르는 칸을 쓴 뒤에도 바로 칠 수 있게 초점을 시트로 돌려준다 */
  const focus = () => {
    injector.get(IUniverInstanceService).focusUnit(workbook.getId());
    injector.get(ILayoutService).focus();
  };
  const cells = cellTools(univer, workbook, {
    focus,
    onPrint: () => {
      onPrint();
      refresh();
    },
  });

  const allValues = () => {
    const { endRow, endColumn } = sheet().getDataRange().getRange();
    return sheet().getRange(0, 0, endRow + 1, endColumn + 1).getRawValues();
  };
  /** 고른 칸을 품은 표 */
  const tableOf = (row: number, column: number) => tableAround(allValues(), row, column);
  // 표를 다 쓰고 Enter로 내려간 빈 칸에서 넣어도 빈 줄이 막대가 되지 않는다
  const chartTableOf = (row: number, column: number) => {
    const values = allValues();
    return withoutEmptyEdges(values, tableAround(values, row, column));
  };
  const charts = chartTools(univer, workbook, chartTableOf, focus);

  const read = (): TSheetState => {
    const now = sheet();
    const range = active();
    const style = (range && ownStyle(workbook, now, range.getRow(), range.getColumn())) || {};
    const freeze = now.getFreeze();
    return {
      bold: !!style.bl,
      italic: !!style.it,
      underline: !!style.ul?.s,
      strike: !!style.st?.s,
      font: style.ff || DEFAULT_FONT_NAME,
      size: style.fs || DEFAULT_SIZE,
      ink: style.cl?.rgb ?? undefined,
      fill: style.bg?.rgb ?? undefined,
      align: style.ht ?? 0,
      wrap: style.tb === WRAP,
      merged: !!range?.isPartOfMerge(),
      pattern: style.n?.pattern ?? "",
      painting,
      gridlines: !now.hasHiddenGridLines(),
      frozen: freeze.xSplit > 0 || freeze.ySplit > 0,
      filtered: !!now.getFilter(),
      linked: !!cells.link(),
      noted: cells.hasNote(),
      validated: !!cells.validation(),
      print: cells.print(),
      chart: charts.pickedId(),
      zoom: Math.round(now.getZoom() * 100),
      canUndo: undoCount > 0,
      canRedo: redoCount > 0,
    };
  };

  let state = read();
  const listeners = new Set<() => void>();
  let waiting = 0;
  /** 끌어 고르는 동안에도 한 번 그릴 때 한 번만 읽는다 */
  const refresh = () => {
    if (waiting) return;
    waiting = requestAnimationFrame(() => {
      waiting = 0;
      const next = read();
      if (JSON.stringify(next) === JSON.stringify(state)) return;
      state = next;
      listeners.forEach((listener) => listener());
    });
  };
  const watching = commands.onCommandExecuted(({ id, params }) => {
    if (/format-painter$/.test(id) && id.includes("operation")) painting = !!(params as { status?: number } | undefined)?.status;
    if (/^(sheet|doc|data-validation)\.(mutation|operation)\.|undo|redo/.test(id)) refresh();
  });
  const rereading = rereadMovedCell(
    commands,
    () => injector.get(IEditorBridgeService),
    (row, column) => row < sheet().getMaxRows() && column < sheet().getMaxColumns(),
  );
  const counting = injector.get(IUndoRedoService).undoRedoStatus$.subscribe(({ undos, redos }) => {
    [undoCount, redoCount] = [undos, redos];
    refresh();
  });

  const picking = injector.get(ISheetDrawingService).focus$.subscribe(refresh);

  const run = async (id: string, params?: object) => {
    await commands.executeCommand(id, params);
    focus();
  };
  const command = (name: string, params?: object) => run(`${CMD}${name}`, params);
  /** 값이 null이면 지운다 */
  const colorWith = (set: string, reset: string) => (value: string | null) => (value ? command(set, { value }) : command(reset));

  const cellsOf = (range: TBookRange): TSortCell[][] => {
    const found = sheet().getRange(range.startRow, range.startColumn, Math.min(2, range.endRow - range.startRow + 1), range.endColumn - range.startColumn + 1);
    return found.getRawValues().map((line, r) =>
      line.map((value, c) => {
        const own = ownStyle(workbook, sheet(), range.startRow + r, range.startColumn + c);
        return { value: value ?? null, bold: !!own?.bl, fill: own?.bg?.rgb ?? null };
      }),
    );
  };

  return {
    ...cells,
    ...charts,
    focus,
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    undo: () => run("univer.command.undo"),
    redo: () => run("univer.command.redo"),
    bold: () => command("set-range-bold"),
    italic: () => command("set-range-italic"),
    underline: () => command("set-range-underline"),
    strike: () => command("set-range-stroke"),
    font: (value: string) => command("set-range-font-family", { value }),
    size: (value: number) => command("set-range-fontsize", { value }),
    ink: colorWith("set-range-text-color", "reset-range-text-color"),
    fill: colorWith("set-background-color", "reset-background-color"),
    border: (kind: TBorder) => {
      active()?.setBorder(kind, kind === "none" ? 0 : 1, LINE_COLOR);
      focus();
    },
    align: (value: number) => command("set-horizontal-text-align", { value }),
    wrap: () => command("set-text-wrap", { value: state.wrap ? 1 : WRAP }),
    merge: () => command(state.merged ? "remove-worksheet-merge" : "add-worksheet-merge-all"),
    pattern: (pattern: string) => {
      active()?.setNumberFormat(pattern);
      focus();
    },
    moreDecimals: () => command("numfmt.add.decimal.command"),
    fewerDecimals: () => command("numfmt.subtract.decimal.command"),
    paint: () => command("set-once-format-painter"),
    clearFormat: () => command("clear-selection-format"),
    find: () => commands.executeCommand("ui.operation.open-find-dialog"),
    // 고른 만큼 넣는다. 앞에 넣는 명령만 수를 받아야 한다
    insertRow: (after: boolean) => command(after ? "insert-row-after" : "insert-row-before", { value: active()?.getHeight() ?? 1 }),
    insertColumn: (after: boolean) => command(after ? "insert-col-after" : "insert-col-before", { value: active()?.getWidth() ?? 1 }),
    removeRow: () => command("remove-row-confirm"),
    removeColumn: () => command("remove-col-confirm"),
    insertSheet: () => command("insert-sheet"),
    addFunction: (value: TFunction) => commands.executeCommand("formula-ui.operation.insert-function", { value }),
    moreFunctions: () => commands.executeCommand("formula-ui.operation.more-functions"),
    /** 고른 칸이 있는 표를 그 열의 차례로 줄을 바꾼다. 합친 칸 때문에 할 수 없으면 false */
    sort: (ascending: boolean): boolean => {
      const picked = active();
      if (!picked) return true;
      const column = picked.getColumn();
      const filter = sheet().getFilter()?.getRange().getRange();
      const isInFilter = filter && picked.getRow() >= filter.startRow && picked.getRow() <= filter.endRow && column >= filter.startColumn && column <= filter.endColumn;
      const range = picked.getHeight() > 1 ? picked.getRange() : isInFilter ? filter : tableOf(picked.getRow(), column);
      const part = sortedPart(range, cellsOf(range));
      if (!part) return true;
      const crosses = sheet().getMergedRanges().some((merged) => {
        const at = merged.getRange();
        return at.startRow <= part.endRow && at.endRow >= part.startRow && at.startColumn <= part.endColumn && at.endColumn >= part.startColumn;
      });
      if (crosses) return false;
      sheet().getRange(part).sort({ column: column - part.startColumn, ascending });
      focus();
      return true;
    },
    filter: () => command("smart-toggle-filter"),
    addCondition: (rule: TConditionRule) => {
      const range = active();
      if (!range) return;
      // 엔진의 규칙과 같은 모양이다(book.ts)
      const cfId = Math.random().toString(36).slice(2, 10);
      sheet().addConditionalFormattingRule({ cfId, ranges: [range.getRange()], stopIfTrue: false, rule });
      focus();
    },
    clearConditions: (all: boolean) => (all ? command("clear-worksheet-conditional-rule") : command("clear-range-conditional-rule")),
    freeze: (kind: TFreeze) => {
      const range = active();
      if (kind === "off") sheet().cancelFreeze();
      else {
        const rows = kind === "row" ? 1 : kind === "here" ? (range?.getRow() ?? 0) : 0;
        const columns = kind === "column" ? 1 : kind === "here" ? (range?.getColumn() ?? 0) : 0;
        if (rows || columns) sheet().setFreeze({ startRow: rows || -1, ySplit: rows, startColumn: columns || -1, xSplit: columns });
      }
      focus();
    },
    gridlines: () => {
      sheet().setHiddenGridlines(state.gridlines);
      focus();
    },
    zoom: (percent: number) => {
      sheet().zoom(percent / 100);
      focus();
    },
    dispose: () => {
      cancelAnimationFrame(waiting);
      listeners.clear();
      watching.dispose();
      rereading.dispose();
      charts.disposeCharts();
      picking.unsubscribe();
      counting.unsubscribe();
    },
  };
};

export type TSheetTools = ReturnType<typeof sheetTools>;
