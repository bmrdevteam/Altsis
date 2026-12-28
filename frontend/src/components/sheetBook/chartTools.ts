/** 시트 엔진에 차트를 얹는다. 자리·크기·되돌리기는 엔진의 떠 있는 칸이 맡고, 여기서는 그 안에 차트를 그리고 가리키는 칸을 따라간다. */
import { createElement, useEffect, useState } from "react";
import { ICommandService, Univer } from "@univerjs/core";
import type { FUniver } from "@univerjs/core/lib/facade";
import { ComponentManager, handleCommonDefaultRangeChangeWithEffectRefCommands, SheetInterceptorService } from "@univerjs/preset-sheets-core";
import { ISheetDrawingService, SetDrawingApplyMutation } from "@univerjs/preset-sheets-drawing";
import { CELL_TYPE, cellValue, TBookCell, TBookRange, TChartSource } from "./book";
import { chartData, insertInto, moveRefs, refsIn, refsOfRange, TChartData, TChartReader, unionOf } from "./chart";
import SheetChart from "./SheetChart";
import { CHART_FACE, engineChart, faceData, isChartDrawing, sourceOf, TEngineChart } from "./sheetResources";

type TWorkbook = ReturnType<FUniver["createWorkbook"]>;
type TWorksheet = ReturnType<TWorkbook["getActiveSheet"]>;

const SIZE = { width: 480, height: 288 };
const newId = () => `c${Math.random().toString(36).slice(2, 10)}`;
/** 칸의 값이나 모양, 보이는 줄이 달라지는 일 */
const REDRAWN = /^(sheet|formula)\.mutation\./;
const isDatePattern = (pattern: string | undefined) => !!pattern && /[ymdhs]/i.test(pattern.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, ""));

type TInsert = { range: TBookRange; direction?: number };
/** 엔진의 방향: 위 0, 오른쪽 1, 아래 2, 왼쪽 3. 아래나 오른쪽이면 고른 것 뒤에 넣은 것이다 */
const isAfter = ({ direction }: TInsert) => direction === 1 || direction === 2;
/** 명령이 끝난 뒤 그 칸들이 있는 곳. 줄·열 끼우기는 엔진의 셈(조건부 색에 맞춘 것)이 첫 칸 앞의 빈 줄까지 넣어 따로 센다 */
const rangeAfter = (range: TBookRange, info: { id: string; params?: object }): TBookRange | null => {
  const inserting = /^sheet\.command\.insert-(row|col)$/.exec(info.id);
  if (!inserting) return unionOf(handleCommonDefaultRangeChangeWithEffectRefCommands(range, info));
  const params = info.params as TInsert;
  const isRow = inserting[1] === "row";
  const [from, to] = isRow ? [params.range.startRow, params.range.endRow] : [params.range.startColumn, params.range.endColumn];
  return insertInto(range, isRow, from, to - from + 1, isAfter(params));
};

const readerOf = (sheet: TWorksheet): TChartReader => {
  const own = sheet.getSheet();
  return {
    cell: (row, column) => {
      const value = cellValue(own.getCellRaw(row, column) as TBookCell | null);
      return { value, text: value === null ? "" : sheet.getRange(row, column).getDisplayValue() || String(value) };
    },
    isHiddenRow: (row) => !own.getRowVisible(row),
    isHiddenColumn: (column) => !own.getColVisible(column),
  };
};

export const chartTools = (univer: Univer, workbook: TWorkbook, tableAt: (row: number, column: number) => TBookRange, focus: () => void) => {
  const injector = univer.__getInjector();
  const commands = injector.get(ICommandService);
  const drawings = injector.get(ISheetDrawingService);
  const unitId = workbook.getId();
  const sheetOf = (id: string) => workbook.getSheets().find((one) => one.getSheetId() === id);

  const chartsIn = (sheet: TWorksheet): TEngineChart[] =>
    (Object.values(drawings.getDrawingData(unitId, sheet.getSheetId()) ?? {}) as unknown[]).filter(isChartDrawing);
  const find = (id: string) => {
    for (const sheet of workbook.getSheets()) {
      const drawing = chartsIn(sheet).find(({ drawingId }) => drawingId === id);
      if (drawing) return { drawing, sheetId: sheet.getSheetId() };
    }
    return null;
  };
  const dataOf = (source: TChartSource, sheetId: string): TChartData => {
    const sheet = sheetOf(source.sheet ?? sheetId);
    return sheet ? chartData(source, readerOf(sheet)) : { categories: [], series: [] };
  };

  /** 떠 있는 칸 안의 차트 */
  const read = (id: string) => {
    const found = find(id);
    if (!found) return null;
    const { data, transform } = found.drawing;
    return { kind: data.kind, title: data.title, data: dataOf(data, found.sheetId), width: transform?.width || SIZE.width, height: transform?.height || SIZE.height };
  };
  const Face = ({ floatDomId = "" }: { floatDomId?: string }) => {
    const [drawn, setDrawn] = useState(() => JSON.stringify(read(floatDomId)));
    useEffect(() => {
      let waiting = 0;
      const again = () => {
        waiting = waiting || requestAnimationFrame(() => {
          waiting = 0;
          setDrawn(JSON.stringify(read(floatDomId)));
        });
      };
      again();
      const watching = commands.onCommandExecuted(({ id }) => {
        if (REDRAWN.test(id)) again();
      });
      return () => {
        cancelAnimationFrame(waiting);
        watching.dispose();
      };
    }, [floatDomId]);
    const chart = JSON.parse(drawn) as ReturnType<typeof read>;
    // 바탕은 놓인 화면의 테마를 따른다
    const style = { width: "100%", height: "100%", border: "1px solid var(--border-color)", background: "var(--background-color)", color: "var(--text-color-1)", boxSizing: "border-box" } as const;
    return createElement("div", { style }, chart && createElement(SheetChart, chart));
  };
  injector.get(ComponentManager).register(CHART_FACE, Face);

  /* 줄·열을 넣고 빼고 칸을 옮기면 가리키는 칸도 따라간다. 되돌리기에 함께 담긴다 */
  const following = injector.get(SheetInterceptorService).interceptAfterCommand({
    getMutations: (info) => {
      const params = info.params as { unitId?: string; subUnitId?: string; toSubUnitId?: string } | undefined;
      const changed = params?.subUnitId ?? params?.toSubUnitId ?? workbook.getActiveSheet().getSheetId();
      const mutations = workbook.getSheets().flatMap((sheet) => {
        const next = chartsIn(sheet).flatMap((drawing) => {
          if ((drawing.data.sheet ?? sheet.getSheetId()) !== changed) return [];
          const data = moveRefs(drawing.data, (range) => rangeAfter(range, info));
          return data === drawing.data ? [] : [{ unitId, subUnitId: sheet.getSheetId(), drawingId: drawing.drawingId, data }];
        });
        return next.length ? [drawings.getBatchUpdateOp(next)] : [];
      });
      const turn = (kind: "redo" | "undo") => mutations.map((one) => ({ id: SetDrawingApplyMutation.id, params: { unitId, subUnitId: one.subUnitId, op: one[kind], objects: one.objects, type: 2 } }));
      return { redos: turn("redo"), undos: turn("undo") };
    },
  });

  /** 고른 차트 */
  const picked = (): TEngineChart | null => {
    const [one, other] = drawings.getFocusDrawings();
    return one && !other && one.unitId === unitId ? (find(one.drawingId)?.drawing ?? null) : null;
  };
  const lookIn = (sheet: TWorksheet) => (row: number, column: number) => {
    const cell = sheet.getSheet().getCellRaw(row, column) as TBookCell | null;
    const value = cellValue(cell);
    if (value === null || value === "") return null;
    const isNumber = typeof value === "number" && cell?.t !== CELL_TYPE.forcedString && !isDatePattern(sheet.getRange(row, column).getNumberFormat());
    return isNumber ? value : String(value);
  };

  return {
    pickedId: () => picked()?.drawingId ?? null,
    pickedChart: () => {
      const data = picked()?.data;
      return data ? sourceOf(data) : null;
    },
    /** 고른 칸이나 고른 칸이 있는 표 */
    chartRange: (): TBookRange => {
      const range = workbook.getActiveRange();
      if (!range) return { startRow: 0, endRow: 0, startColumn: 0, endColumn: 0 };
      return range.getHeight() * range.getWidth() > 1 ? range.getRange() : tableAt(range.getRow(), range.getColumn());
    },
    /** 그 칸들로 만든 차트의 자료 */
    chartRefs: (range: TBookRange, sheetId?: string, byRow?: boolean) => refsOfRange(range, lookIn(sheetOf(sheetId ?? "") ?? workbook.getActiveSheet()), byRow),
    chartPreview: (source: TChartSource): TChartData => dataOf(source, workbook.getActiveSheet().getSheetId()),
    /** 고른 차트를 고친다. 고른 것이 없으면 자료 옆에 새로 놓는다 */
    putChart: async (data: TChartSource) => {
      const now = picked();
      const sheet = workbook.getActiveSheet();
      const subUnitId = sheet.getSheetId();
      if (now) {
        await commands.executeCommand("sheet.command.set-sheet-image", { unitId, drawings: [{ unitId, subUnitId, drawingId: now.drawingId, data: faceData(data) }] });
        focus();
        return;
      }
      const table = unionOf(refsIn(data)) ?? { startRow: 0, endRow: 0, startColumn: 0, endColumn: 0 };
      const seen = sheet.getVisibleRange();
      // 표가 넓어 오른쪽이 화면 밖이면 표 아래에 놓는다
      const isBeside = !seen || table.endColumn + 3 <= seen.endColumn;
      const spot = isBeside ? { row: table.startRow, column: table.endColumn + 1, x: 16, y: 0 } : { row: table.endRow + 1, column: table.startColumn, x: 0, y: 16 };
      const sizes = { row: (r: number) => sheet.getRowHeight(r), column: (c: number) => sheet.getColumnWidth(c) };
      const made = engineChart(unitId, subUnitId, { id: newId(), ...data, ...spot, ...SIZE }, sizes);
      await commands.executeCommand("sheet.command.insert-sheet-image", { unitId, drawings: [made] });
      focus();
    },
    removeChart: () => commands.executeCommand("sheet.command.delete-drawing"),
    disposeCharts: () => following.dispose(),
  };
};
