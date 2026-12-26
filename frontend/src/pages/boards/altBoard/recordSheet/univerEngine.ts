/**
 * 기록 시트의 엔진. 시트 라이브러리(Univer)를 부르는 곳은 이 파일 하나이고,
 * 크기가 커서(압축 뒤 약 1.7MB) 시트를 열 때만 받는다(RecordSheet의 import()).
 *
 * 엔진은 글자만 안다. 값의 뜻(숫자·날짜·선택지)과 저장은 RecordSheet가 맡는다.
 *  - 사용자가 바꾼 칸은 onEdits로 알린다. 되돌리기·다시 하기로 바뀐 칸도 같은 길로 온다.
 *  - setCells는 되돌리기 기록에 남지 않고 onEdits도 부르지 않는다.
 */
import { IUndoRedoService, LifecycleService, LocaleType, LogLevel, mergeLocales, Univer } from "@univerjs/core";
import { FUniver, TUniverCell, TUniverRange } from "@univerjs/core/lib/facade";
import { UniverSheetsCorePreset } from "@univerjs/preset-sheets-core";
import coreEn from "@univerjs/preset-sheets-core/locales/en-US";
import coreKo from "@univerjs/preset-sheets-core/locales/ko-KR";
import { UniverSheetsDataValidationPreset } from "@univerjs/preset-sheets-data-validation";
import validationEn from "@univerjs/preset-sheets-data-validation/locales/en-US";
import validationKo from "@univerjs/preset-sheets-data-validation/locales/ko-KR";
import { defaultTheme } from "@univerjs/themes";
import "@univerjs/preset-sheets-core/lib/index.css";
import "@univerjs/preset-sheets-data-validation/lib/index.css";
import { parseTsv, pasteCells, TCellAt, TCellRange, TSheetColumn } from "./sheetCells";
import { primaryScale, TSheetColors } from "./sheetTheme";

export type TCellText = TCellAt & { text: string };
export type TCellEdit = TCellText & { before: string };

export type TEngineOptions = {
  host: HTMLElement;
  columns: TSheetColumn[];
  texts: string[][];
  colors: TSheetColors;
  language: "ko" | "en";
  frozen: boolean;
  /** 첫 그림을 그렸다. 이때부터 칸을 고르고 옮길 수 있다. */
  onReady: () => void;
  onEdits: (edits: TCellEdit[]) => void;
  onSelect: (range: TCellRange, active: TCellAt) => void;
};

export type TSheetEngine = {
  /** 되돌리기 기록 없이 칸을 고쳐 그린다 */
  setCells: (cells: (TCellText & { invalid?: boolean })[]) => void;
  /** 사용자가 고친 것처럼 쓴다(되돌릴 수 있다) */
  write: (cells: TCellText[]) => void;
  textsNow: () => string[][];
  select: (at: TCellAt) => void;
  undo: () => void;
  redo: () => void;
  setFrozen: (frozen: boolean) => void;
  /** 고치던 칸을 마무리한다 */
  endEditing: () => Promise<unknown>;
  dispose: () => void;
};

const UNIT = "records";
const SHEET = "s";
/** 글자 서식. 엔진이 「1/2」를 날짜로, 「5%」를 0.05로 바꾸지 않게 한다. */
const TEXT_PATTERN = "@@@";
const STRING_CELL = 1;
const ROW_HEIGHT = 32;
/** 엔진 생애 단계: 0 시작, 1 준비, 2 첫 그림, 3 안정 */
const RENDERED = 2;
const STEADY = 3;
/** 선택지 칸: 틀린 값도 일단 받아 빨갛게 보이고(errorStyle), 글자 옆에 화살표만 그린다(renderMode) */
const WARN_ONLY = 2;
const ARROW = 1;

/**
 * 막는 명령. 행과 열이 곧 응답과 항목이라 자리를 바꾸거나 늘리고 지우면 안 되고,
 * 글자 꾸밈은 저장되지 않으므로 되는 것처럼 보이지 않게 한다.
 */
const BLOCKED =
  /^sheet\.command\.(insert-|remove-|move-(range|rows|cols)|delete-range|add-worksheet|paste-(format|besides|col)|optional-paste|set-(range-)?(bold|italic|underline|stroke|overline|subscript|superscript|font|text-color|background|border|text-wrap|text-rotation|horizontal|vertical|style)|set-worksheet-(row|column)-count|hide-|.*protection|clear-selection-format|apply-format)/;

const cellText = (cell: TUniverCell | null | undefined): string => {
  if (!cell) return "";
  if (cell.f) return cell.f; // 수식은 아직 계산하지 않는다. 적은 글자 그대로 둔다.
  if (cell.p?.body) return (cell.p.body.dataStream || "").replace(/\r\n$/, "").replace(/\r/g, "\n");
  return cell.v === null || cell.v === undefined ? "" : String(cell.v);
};

export const mountUniver = (options: TEngineOptions): TSheetEngine => {
  const { host, columns, colors } = options;
  const texts = options.texts.map((line) => line.slice());
  const rowCount = texts.length;

  const root = document.createElement("div");
  root.style.cssText = "width:100%;height:100%";
  host.appendChild(root);

  const line = { s: 1, cl: { rgb: colors.line } };
  const styleOf = (col: number, invalid = false) => ({
    n: { pattern: TEXT_PATTERN },
    ht: columns[col].kind === "number" ? 3 : 1,
    vt: 2,
    tb: 2, // 넘치는 글은 칸에서 자른다
    fs: 10,
    ff: "Pretendard, sans-serif",
    cl: { rgb: invalid ? colors.invalidText : columns[col].kind === "locked" ? colors.subText : colors.text },
    bg: { rgb: invalid ? colors.invalid : columns[col].kind === "locked" ? colors.locked : colors.background },
    pd: { l: 8, r: 8 },
    bd: { b: line, r: line }, // 바탕색을 칠한 칸은 엔진의 눈금선을 덮으므로 선을 따로 긋는다
  });
  const cellOf = (col: number, text: string, invalid?: boolean) => ({
    v: text,
    t: STRING_CELL,
    p: null,
    f: null,
    si: null,
    s: styleOf(col, invalid),
  });

  const korean = options.language === "ko";
  const locale = korean ? LocaleType.KO_KR : LocaleType.EN_US;
  const univer = new Univer({
    logLevel: LogLevel.WARN,
    locale,
    locales: { [locale]: korean ? mergeLocales(coreKo, validationKo) : mergeLocales(coreEn, validationEn) },
    theme: { ...defaultTheme, primary: primaryScale(colors.primary) },
  });
  const presets = [
    UniverSheetsCorePreset({
      container: root,
      header: false,
      toolbar: false,
      footer: false,
      formulaBar: false,
      contextMenu: false,
      disableAutoFocus: true,
      sheets: { disableForceStringAlert: true, disableForceStringMark: true },
      disableTextFormatAlert: true,
      disableTextFormatMark: true,
    }),
    UniverSheetsDataValidationPreset({ showEditOnDropdown: false, showSearchOnDropdown: false }),
  ];
  for (const { plugins } of presets) {
    for (const entry of plugins) {
      if (Array.isArray(entry)) univer.registerPlugin(entry[0], entry[1]);
      else univer.registerPlugin(entry);
    }
  }
  const api = FUniver.newAPI(univer);

  const freeze = (on: boolean) => ({ xSplit: on ? 1 : 0, ySplit: 0, startRow: -1, startColumn: on ? 1 : -1 });
  const cellData: Record<number, Record<number, object>> = {};
  texts.forEach((line, r) => {
    cellData[r] = {};
    line.forEach((text, c) => {
      cellData[r][c] = cellOf(c, text);
    });
  });
  const workbook = api.createWorkbook({
    id: UNIT,
    sheetOrder: [SHEET],
    sheets: {
      [SHEET]: {
        id: SHEET,
        name: SHEET,
        rowCount,
        columnCount: columns.length,
        defaultRowHeight: ROW_HEIGHT,
        // 높이를 못 박아, 칸을 고친 줄만 글에 맞춰 줄어들지 않게 한다
        rowData: Object.fromEntries(texts.map((_, r) => [r, { h: ROW_HEIGHT, ia: 0 }])),
        columnData: Object.fromEntries(columns.map((column, c) => [c, { w: column.width }])),
        columnHeader: { height: 34 },
        cellData,
        freeze: freeze(options.frozen),
      },
    },
  });
  const sheet = workbook.getActiveSheet();

  const headerStyle = {
    backgroundColor: colors.header,
    fontColor: colors.text,
    borderColor: colors.line,
    fontSize: 13,
    fontFamily: "Pretendard, sans-serif",
  };
  /** 열 이름에 항목 이름을 쓴다. 엔진이 첫 그림을 그린 뒤에야 받는다. */
  const paintHeaders = () => {
    workbook.customizeColumnHeader({
      headerStyle: { ...headerStyle, textAlign: "left" },
      columnsCfg: columns.map((column) => column.label),
    });
    workbook.customizeRowHeader({ headerStyle: { ...headerStyle, fontColor: colors.subText, fontSize: 12 } });
  };
  let painted = false;
  let steadyTimer: number | undefined;

  columns.forEach((column, c) => {
    if (column.kind !== "choice" || !column.options?.length || !rowCount) return;
    const rule = api
      .newDataValidation()
      .requireValueInList(column.options, false, true)
      .setOptions({ allowBlank: true, showErrorMessage: false, errorStyle: WARN_ONLY, renderMode: ARROW })
      .build();
    sheet.getRange(0, c, rowCount, 1).setDataValidation(rule);
  });
  univer.__getInjector().get(IUndoRedoService).clearUndoRedo(UNIT);

  const setCells: TSheetEngine["setCells"] = (cells) => {
    if (!cells.length) return;
    const cellValue: Record<number, Record<number, object>> = {};
    for (const { row, col, text, invalid } of cells) {
      if (!texts[row]) continue;
      texts[row][col] = text;
      (cellValue[row] = cellValue[row] || {})[col] = cellOf(col, text, invalid);
    }
    api.syncExecuteCommand("sheet.mutation.set-range-values", { unitId: UNIT, subUnitId: SHEET, cellValue });
  };

  const write: TSheetEngine["write"] = (cells) => {
    if (!cells.length) return;
    const value: Record<number, Record<number, object>> = {};
    for (const { row, col, text } of cells) {
      (value[row] = value[row] || {})[col] = { v: text, t: STRING_CELL, p: null, f: null, si: null };
    }
    api.syncExecuteCommand("sheet.command.set-range-values", { unitId: UNIT, subUnitId: SHEET, value });
  };

  let selection: TCellRange = { top: 0, left: 0, bottom: 0, right: 0 };
  const inside = (range: TUniverRange): TCellRange => {
    const clamp = (n: number, max: number) => Math.min(Math.max(Number.isFinite(n) ? n : 0, 0), Math.max(0, max));
    return {
      top: clamp(range.startRow, rowCount - 1),
      left: clamp(range.startColumn, columns.length - 1),
      bottom: Number.isFinite(range.endRow) ? clamp(range.endRow, rowCount - 1) : rowCount - 1,
      right: Number.isFinite(range.endColumn) ? clamp(range.endColumn, columns.length - 1) : columns.length - 1,
    };
  };

  const onSelection = (event: { selections?: TUniverRange[] }) => {
    const range = event.selections?.[0];
    if (!range) return;
    selection = inside(range);
    options.onSelect(selection, { row: selection.top, col: selection.left });
  };

  const listeners = [
    api.addEvent(api.Event.LifeCycleChanged, ({ stage }) => {
      if (painted || stage < RENDERED) return;
      painted = true;
      paintHeaders();
      // 엔진은 첫 그림 뒤 3초를 쉬고 안정 단계로 가는데, 그때까지는 칸을 골라도 알려 오지 않는다. 바로 넘긴다.
      steadyTimer = window.setTimeout(() => {
        univer.__getInjector().get(LifecycleService).stage = STEADY;
      }, 0);
      options.onReady();
    }),
    api.addEvent(api.Event.BeforeCommandExecute, (event) => {
      if (BLOCKED.test(event.id)) event.cancel = true;
    }),
    api.addEvent(api.Event.BeforeSheetEditStart, (event) => {
      if (columns[event.column]?.kind === "locked") event.cancel = true;
    }),
    api.addEvent(api.Event.SheetValueChanged, (event) => {
      const edits: TCellEdit[] = [];
      const dressed: TCellText[] = [];
      for (const changed of event.effectedRanges || []) {
        const range = inside(changed.getRange());
        const cells = sheet
          .getRange(range.top, range.left, range.bottom - range.top + 1, range.right - range.left + 1)
          .getCellDatas();
        cells.forEach((line, r) =>
          line.forEach((cell, c) => {
            const [row, col, text] = [range.top + r, range.left + c, cellText(cell)];
            if (cell?.p || cell?.f) dressed.push({ row, col, text });
            if (texts[row][col] === text) return;
            edits.push({ row, col, text, before: texts[row][col] });
            texts[row][col] = text;
          })
        );
      }
      setCells(dressed); // 입력 칸이 붙인 꾸밈(여러 줄·수식 색)을 걷고 글자만 남긴다
      if (edits.length) options.onEdits(edits);
    }),
    // 시트를 연 뒤 첫 선택은 SelectionChanged로 오지 않아 끝난 때(MoveEnd)도 함께 듣는다
    api.addEvent(api.Event.SelectionChanged, onSelection),
    api.addEvent(api.Event.SelectionMoveEnd, onSelection),
  ];

  /**
   * 붙여넣기는 글자만 받는다. 엔진에 맡기면 엑셀의 서식·병합까지 들어오고 행이 늘어난다.
   * 칸을 고치는 중이면 엔진의 입력 칸이 받게 둔다.
   */
  const onPaste = (event: ClipboardEvent) => {
    if (workbook.isCellEditing()) return;
    const text = event.clipboardData?.getData("text/plain");
    event.preventDefault();
    event.stopImmediatePropagation();
    if (text) write(pasteCells(parseTsv(text), selection, columns, rowCount));
  };
  const focusInside = () => root.contains(document.activeElement) || !!document.activeElement?.closest("[data-u-comp]");
  const onDocumentPaste = (event: ClipboardEvent) => {
    if (focusInside()) onPaste(event);
  };
  /** 엔진의 Ctrl+V는 클립보드를 직접 읽어(권한 창이 뜬다) 위 길을 지나친다. 단축키를 막고 브라우저의 붙여넣기를 쓴다. */
  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.code === "KeyV" && focusInside() && !workbook.isCellEditing()) {
      event.stopImmediatePropagation();
    }
  };
  document.addEventListener("paste", onDocumentPaste, true);
  window.addEventListener("keydown", onKeyDown, true);

  return {
    setCells,
    write,
    textsNow: () => texts,
    select: ({ row, col }) => {
      if (!texts[row]) return;
      sheet.getRange(row, col).activate();
      const seen = sheet.getVisibleRange();
      if (!seen || row < seen.startRow || row >= seen.endRow) sheet.scrollToCell(Math.max(0, row - 3), 0);
    },
    undo: () => void api.undo(),
    redo: () => void api.redo(),
    setFrozen: (on) => void sheet.setFreeze(freeze(on)),
    endEditing: () => (workbook.isCellEditing() ? workbook.endEditingAsync(true) : Promise.resolve()),
    dispose: () => {
      window.clearTimeout(steadyTimer);
      document.removeEventListener("paste", onDocumentPaste, true);
      window.removeEventListener("keydown", onKeyDown, true);
      listeners.forEach((listener) => listener.dispose());
      // 엔진이 자기 React 뿌리를 지우므로, 바깥 화면이 그리는 중이 아닐 때 치운다
      setTimeout(() => {
        univer.dispose();
        root.remove();
      }, 0);
    },
  };
};
