import type { FUniver } from "@univerjs/core/lib/facade";
import type { TBookStyle } from "./book";

type TWorkbook = ReturnType<FUniver["createWorkbook"]>;
type TWorksheet = ReturnType<TWorkbook["getActiveSheet"]>;

/** 칸에 정해 둔 모양. 엔진의 getCellStyleData는 조건부 색까지 칠해진 모양을 주므로 쓰지 않는다. */
export const ownStyle = (workbook: TWorkbook, sheet: TWorksheet, row: number, column: number): TBookStyle | null =>
  (workbook.getWorkbook().getStyles().get(sheet.getSheet().getCellRaw(row, column)?.s) as TBookStyle | undefined) ?? null;
