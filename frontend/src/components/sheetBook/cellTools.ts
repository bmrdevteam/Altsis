/** 칸과 시트에 딸린 것(링크·메모·그림·입력 제한·인쇄 모양)을 엔진에 시키는 일. sheetTools.ts가 함께 내보낸다. */
import { ICommandService, IUniverInstanceService, Univer } from "@univerjs/core";
import type { FUniver } from "@univerjs/core/lib/facade";
import { cellValue, CELL_TYPE, rangeOfName, TBookCell, TBookLink, TBookPicture, TBookPrint, TBookStyle, TBookValidation } from "./book";
import { inOneUndo } from "./sheetDesk";
import { ownStyle } from "./ownStyle";
import { ARROW, engineImage } from "./sheetResources";
import { isOpenable } from "./xlsxLinks";

type TWorkbook = ReturnType<FUniver["createWorkbook"]>;

/** 링크를 건 칸의 글자. 엑셀과 같은 색이다 */
const LINK_INK = "#0563c1";
const LINK_STYLE: TBookStyle = { cl: { rgb: LINK_INK }, ul: { s: 1 } };
/** 넣은 사진이 처음에 차지하는 가장 큰 크기(px) */
const LARGEST = 480;

const newId = () => Math.random().toString(36).slice(2, 10);

export type TPickedPicture = { src: string; width: number; height: number };

export const cellTools = (univer: Univer, workbook: TWorkbook, { focus, onPrint }: { focus: () => void; onPrint: () => void }) => {
  const injector = univer.__getInjector();
  const commands = injector.get(ICommandService);
  const sheet = () => workbook.getActiveSheet();
  const first = () => {
    const range = workbook.getActiveRange();
    return range && { row: range.getRow(), column: range.getColumn() };
  };
  const cellAt = (row: number, column: number) => sheet().getSheet().getCellRaw(row, column) as TBookCell | null | undefined;
  const target = () => ({ unitId: workbook.getId(), subUnitId: sheet().getSheetId() });
  const asOne = (work: () => Promise<unknown>) => inOneUndo(univer, workbook.getId(), work).then(focus);

  const link = (): TBookLink | null => {
    const at = first();
    return (at && cellAt(at.row, at.column)?.custom?.link) || null;
  };
  const print = (): TBookPrint => (sheet().getCustomMetadata() as { print?: TBookPrint } | undefined)?.print ?? {};

  return {
    /** 시트의 id와 이름 */
    sheets: () => workbook.getSheets().map((one) => ({ id: one.getSheetId(), name: one.getSheetName() })),
    link,
    /** 고른 첫 칸에 링크를 건다. 빈 칸이면 갈 곳을 글로 적는다. null이면 지운다 */
    setLink: (next: TBookLink | null) => {
      const at = first();
      if (!at) return;
      const cell = cellAt(at.row, at.column);
      const value = cellValue(cell);
      const isBlank = !cell?.f && (value === null || value === "");
      const label = next && ("url" in next ? next.url.replace(/^(mailto|tel):/i, "") : workbook.getSheets().find((one) => one.getSheetId() === next.sheet)?.getSheetName());
      const { cl, ul, ...own } = ownStyle(workbook, sheet(), at.row, at.column) ?? {};
      const style = next ? { ...own, cl, ul, ...LINK_STYLE } : { ...own, cl: cl?.rgb === LINK_INK ? null : cl, ul: cl?.rgb === LINK_INK ? null : ul };
      sheet().getRange(at.row, at.column).setValues({ [at.row]: { [at.column]: { custom: { link: next }, s: style, ...(isBlank && label && { v: label, t: CELL_TYPE.string }) } } });
      focus();
    },
    /** 고른 칸의 링크로 간다 */
    openLink: () => {
      const goal = link();
      if (!goal) return;
      if ("url" in goal) {
        if (isOpenable(goal.url)) window.open(goal.url, "_blank", "noopener");
        return;
      }
      const to = workbook.getSheets().find((one) => one.getSheetId() === goal.sheet)?.activate();
      const range = rangeOfName(goal.cell ?? "A1");
      if (to && range) to.getRange(range).activate();
    },
    hasNote: () => {
      const at = first();
      return !!at && !!sheet().getRange(at.row, at.column).getNote();
    },
    note: () => {
      injector.get(IUniverInstanceService).focusUnit(workbook.getId());
      return commands.executeCommand("sheet.operation.add-note-popup", { trigger: "ribbon" });
    },
    /** 고른 칸 자리에 사진을 놓는다 */
    addPicture: ({ src, width, height }: TPickedPicture) => {
      const at = first() ?? { row: 0, column: 0 };
      const scale = Math.min(1, LARGEST / Math.max(width, height));
      const now = sheet();
      const sizes = { row: (r: number) => now.getRowHeight(r), column: (c: number) => now.getColumnWidth(c) };
      const picture: TBookPicture = { id: newId(), src, ...at, x: 0, y: 0, width: Math.round(width * scale), height: Math.round(height * scale) };
      return commands.executeCommand("sheet.command.insert-sheet-image", { unitId: workbook.getId(), drawings: [engineImage(workbook.getId(), now.getSheetId(), picture, sizes)] });
    },
    /** 고른 첫 칸에 걸린 입력 제한 */
    validation: (): TBookValidation | null => {
      const at = first();
      return ((at && sheet().getRange(at.row, at.column).getDataValidation()?.rule) as TBookValidation | undefined) ?? null;
    },
    /** 고른 칸에 입력 제한을 건다. null이면 지운다 */
    setValidation: (rule: Pick<TBookValidation, "type" | "operator" | "formula1" | "formula2"> | null) => {
      const range = workbook.getActiveRange()?.getRange();
      if (!range) return undefined;
      return asOne(async () => {
        await commands.executeCommand("sheets.command.clear-range-data-validation", { ...target(), ranges: [range] });
        if (rule) await commands.executeCommand("sheet.command.addDataValidation", { ...target(), rule: { uid: newId(), ranges: [range], allowBlank: true, errorStyle: 1, showErrorMessage: true, renderMode: ARROW, ...rule } });
      });
    },
    print,
    /** 적은 것만 바꾼다 */
    setPrint: (next: TBookPrint) => {
      sheet().setCustomMetadata({ ...sheet().getCustomMetadata(), print: { ...print(), ...next } });
      onPrint();
    },
  };
};
