/**
 * 시트 문서의 편집 엔진. 수식 줄·시트 탭·찾기 창·필터 창은 라이브러리의 것을 쓰고, 도구 줄은 네 모드가 함께 쓰는 것을 쓴다(SheetRibbon.tsx).
 * 크기가 커서(압축 뒤 약 1.7MB) 시트를 고칠 때만 받는다(SheetEditor의 import()).
 */
import type { FUniver } from "@univerjs/core/lib/facade";
import { UniverSheetsCorePreset } from "@univerjs/preset-sheets-core";
import coreEn from "@univerjs/preset-sheets-core/locales/en-US";
import coreKo from "@univerjs/preset-sheets-core/locales/ko-KR";
import { UniverSheetsConditionalFormattingPreset } from "@univerjs/preset-sheets-conditional-formatting";
import conditionEn from "@univerjs/preset-sheets-conditional-formatting/locales/en-US";
import conditionKo from "@univerjs/preset-sheets-conditional-formatting/locales/ko-KR";
import { UniverSheetsDataValidationPreset } from "@univerjs/preset-sheets-data-validation";
import validationEn from "@univerjs/preset-sheets-data-validation/locales/en-US";
import validationKo from "@univerjs/preset-sheets-data-validation/locales/ko-KR";
import { UniverSheetsDrawingPreset } from "@univerjs/preset-sheets-drawing";
import drawingEn from "@univerjs/preset-sheets-drawing/locales/en-US";
import drawingKo from "@univerjs/preset-sheets-drawing/locales/ko-KR";
import { UniverSheetsFilterPreset } from "@univerjs/preset-sheets-filter";
import filterEn from "@univerjs/preset-sheets-filter/locales/en-US";
import filterKo from "@univerjs/preset-sheets-filter/locales/ko-KR";
import { UniverSheetsFindReplacePreset } from "@univerjs/preset-sheets-find-replace";
import findEn from "@univerjs/preset-sheets-find-replace/locales/en-US";
import findKo from "@univerjs/preset-sheets-find-replace/locales/ko-KR";
import { UniverSheetsNotePreset } from "@univerjs/preset-sheets-note";
import noteEn from "@univerjs/preset-sheets-note/locales/en-US";
import noteKo from "@univerjs/preset-sheets-note/locales/ko-KR";
import { UniverSheetsSortPlugin } from "@univerjs/sheets-sort";
import "@univerjs/sheets-sort/facade";
import "@univerjs/preset-sheets-core/lib/index.css";
import "@univerjs/preset-sheets-conditional-formatting/lib/index.css";
import "@univerjs/preset-sheets-data-validation/lib/index.css";
import "@univerjs/preset-sheets-drawing/lib/index.css";
import "@univerjs/preset-sheets-filter/lib/index.css";
import "@univerjs/preset-sheets-note/lib/index.css";
import "@univerjs/preset-sheets-find-replace/lib/index.css";
import i18n from "i18n";
import { LOOKS, TLookId } from "components/samples/looks";
import { dressedCells } from "components/samples/render/sheetDress";
import { TBook, TBookCell, TBookRange } from "./book";
import { isWritingOutside, keepFocus } from "./keepFocus";
import { nameSidebar } from "./nameSidebar";
import type { TSheetDraft, TSheetPlaced } from "./sheetDraft";
import { ownStyle } from "./ownStyle";
import { trimPictureMenu } from "./pictureMenu";
import { computed, endEditing, putOps } from "./sheetDesk";
import { restyle, TRestyledSheet } from "./sheetRestyle";
import { isDarkColor, TSheetColors } from "./sheetTheme";
import { sheetView, TSheetView } from "./readSheet";
import { bookOfEngine, engineBook, TEngineBook } from "./sheetResources";
import { sheetTools, TSheetTools } from "./sheetTools";
import { RENDERED, startUniver } from "./startUniver";

type TWorkbook = ReturnType<FUniver["createWorkbook"]>;

export type TBookEngineOptions = {
  host: HTMLElement;
  book: TBook;
  colors: TSheetColors;
  language: "ko" | "en";
  /** 다 열리면 바로 칠 수 있게 시트에 초점을 둔다 */
  focusOnOpen?: boolean;
  /** 사용자가 내용을 바꿨다(되돌리기 포함). 수식이 다시 계산된 것은 알리지 않는다. */
  onEdit: () => void;
  /** 칸에 치는 중이다. 글은 칸을 떠날 때 책에 들어간다. */
  onTyping: () => void;
  /** 칸에 치던 일이 끝났다. Esc로 그만뒀으면 kept는 false */
  onTypingEnd: (kept: boolean) => void;
};

export type TBookEngine = {
  /** 고치던 칸을 마무리하고 지금 내용을 돌려준다 */
  read: () => Promise<TBook>;
  /** Alter가 읽는 지금 시트. 고치던 칸은 그대로 둔다 */
  view: () => TSheetView;
  /** 고치던 칸을 두고 지금 내용만 본다. active는 보고 있는 시트 */
  peek: () => { book: TBook; active: string };
  /** 칸의 모양만 바꾼다(되돌리기 한 번) */
  restyle: (sheets: TRestyledSheet[]) => Promise<void>;
  /** AI가 적은 명령을 하고, 스타일을 바꾸는 초안이면 이어서 모든 시트를 갈아입힌다. worn은 지금 입은 스타일. 되돌리기 한 번이면 없던 일이 된다 */
  insertDraft: (draft: TSheetDraft, worn: TLookId | null) => Promise<TSheetPlaced>;
  tools: TSheetTools;
  setDark: (dark: boolean) => void;
  dispose: () => void;
};

/** xlsx에 적지 않는 것(글자 돌리기·칸 잠금·표 테마·칸 안의 그림·그림 자르기)은 저장되는 것처럼 보이지 않게 막고 메뉴에서도 뺀다 */
const UNSAVED = /^sheet\.(command\.(set-text-rotation|.*protection|.*permission|.*theme-style|insert-cell-image|toggle-flip|(un)?group-sheet-image)|operation\.(edit-sheet-image|open-image-crop|auto-image-crop))/i;
const HIDDEN_MENUS = [
  "sheet.command.set-text-rotation",
  "sheet.command.add-range-protection-from-toolbar",
  "sheet.command.add-range-protection-from-context-menu",
  "sheet.command.set-range-protection-from-context-menu",
  "sheet.command.delete-range-protection-from-context-menu",
  "sheet.command.view-sheet-permission-from-context-menu",
  "sheet.command.add-range-protection-from-sheet-bar",
  "sheet.command.change-sheet-protection-from-sheet-bar",
  "sheet.command.delete-worksheet-protection-from-sheet-bar",
  "sheet.command.view-sheet-permission-from-sheet-bar",
  "sheet.contextMenu.permission",
  "sheet.command.save-cell-images",
  "sheet.command.toggle-note-popup",
  "contextMenu.drawing-group",
];
type TInsert = { range: TBookRange; cellValue?: Record<number, Record<number, TBookCell>> };
/**
 * 새 줄·열은 앞줄의 모양을 물려받는데, 엔진은 조건부 색까지 칠해진 모양을 베껴 색이 칸에 굳는다.
 * 넣기 직전에 앞줄 칸의 본래 모양으로 바꾼다.
 */
const inheritOwnStyle = (workbook: TWorkbook, { range, cellValue = {} }: TInsert, isRow: boolean) => {
  for (const [r, line] of Object.entries(cellValue)) {
    for (const [c, cell] of Object.entries(line)) {
      const [row, column] = isRow ? [range.startRow - 1, Number(c)] : [Number(r), range.startColumn - 1];
      const own = ownStyle(workbook, workbook.getActiveSheet(), row, column);
      if (own) cell.s = JSON.parse(JSON.stringify(own));
      else delete line[Number(c)];
    }
  }
};
/** 줄 높이 맞춤·필터 표시·잠금 계산은 열기만 해도 일어나 고친 것으로 치지 않는다 */
const isContentChange = (id: string) => /^(sheet|data-validation)\.mutation\./.test(id) && !/auto-height|mark-dirty|permission|re-calc-filter|toggle-note-popup/.test(id);

/** 라이브러리가 우리말로 옮기지 않은 글과, 우리 화면과 낱말이 다른 글 */
const untranslated = () => ({
  "sheets-note-ui": {
    note: { placeholder: i18n.t("editor:sheet.note") },
    rightClick: { addNote: i18n.t("editor:sheet.note"), deleteNote: i18n.t("editor:sheet.noteDelete") },
  },
  "sheets-ui": {
    statusbar: {
      sum: i18n.t("editor:sheet.functions.SUM"),
      average: i18n.t("editor:sheet.functions.AVERAGE"),
      min: i18n.t("editor:sheet.functions.MIN"),
      max: i18n.t("editor:sheet.functions.MAX"),
      count: i18n.t("editor:sheet.numberCount"),
      countA: i18n.t("editor:sheet.functions.COUNT"),
    },
  },
});

export const mountBook = ({ host, book, colors, language, focusOnOpen, onEdit, onTyping, onTypingEnd }: TBookEngineOptions): TBookEngine => {
  const root = document.createElement("div");
  root.style.cssText = "width:100%;height:100%";
  host.appendChild(root);
  const releaseFocus = keepFocus(root);
  const releaseNames = nameSidebar(root);

  const { univer, api } = startUniver({
    language,
    primary: colors.primary,
    dark: isDarkColor(colors.background),
    presets: [
      UniverSheetsCorePreset({
        container: root,
        header: true,
        toolbar: false,
        formulaBar: true,
        contextMenu: true,
        disableAutoFocus: true,
        menu: Object.fromEntries(HIDDEN_MENUS.map((id) => [id, { hidden: true }])),
      }),
      UniverSheetsFindReplacePreset(),
      UniverSheetsFilterPreset(),
      UniverSheetsConditionalFormattingPreset(),
      UniverSheetsDataValidationPreset({ showEditOnDropdown: false, showSearchOnDropdown: false }),
      UniverSheetsNotePreset(),
      UniverSheetsDrawingPreset(),
      { plugins: [UniverSheetsSortPlugin] },
    ],
    locales: { ko: [coreKo, findKo, filterKo, conditionKo, validationKo, noteKo, drawingKo, untranslated()], en: [coreEn, findEn, filterEn, conditionEn, validationEn, noteEn, drawingEn] },
  });
  const workbook = api.createWorkbook(engineBook(book));

  let edits = 0;
  const changed = () => {
    edits += 1;
    onEdit();
  };
  const tools = sheetTools(univer, api, workbook, changed);
  // 엑셀처럼 Ctrl(⌘)을 누르고 누르면 링크로 간다. 그 칸을 고른 뒤에 연다
  const onClick = ({ target, ctrlKey, metaKey }: MouseEvent) => {
    if ((ctrlKey || metaKey) && target instanceof HTMLCanvasElement) setTimeout(tools.openLink, 0);
  };
  root.addEventListener("click", onClick, true);
  const listeners = [
    api.addEvent(api.Event.LifeCycleChanged, ({ stage }) => {
      if (stage < RENDERED) return;
      releaseFocus();
      if (focusOnOpen && stage === RENDERED && !isWritingOutside(root)) tools.focus();
      trimPictureMenu(univer);
    }),
    api.addEvent(api.Event.SheetEditChanging, onTyping),
    api.addEvent(api.Event.SheetEditEnded, ({ isConfirm }) => onTypingEnd(isConfirm)),
    api.addEvent(api.Event.BeforeCommandExecute, (event) => {
      if (UNSAVED.test(event.id)) event.cancel = true;
      const inserting = /^sheet\.command\.insert-(row|col)$/.exec(event.id);
      if (inserting) inheritOwnStyle(workbook, event.params, inserting[1] === "row");
    }),
    api.addEvent(api.Event.CommandExecuted, ({ id, options }) => {
      if (isContentChange(id) && !options?.fromFormula && !options?.applyFormulaCalculationResult) {
        changed();
      }
    }),
  ];

  const snapshot = (): TBook => {
    const saved = JSON.parse(JSON.stringify(workbook.save())) as TEngineBook;
    // 끌어 채운 칸은 수식을 첫 칸과 나눠 쓴다(si). 파일에는 칸마다 자기 수식을 적는다.
    for (const sheet of workbook.getSheets()) {
      const id = sheet.getSheetId();
      const cells = saved.sheets[id]?.cellData ?? {};
      for (const [r, line] of Object.entries(cells)) {
        for (const [c, cell] of Object.entries(line as Record<string, TBookCell>)) {
          if (cell?.si) cell.f = sheet.getRange(Number(r), Number(c)).getFormula() || cell.f;
        }
      }
    }
    return bookOfEngine(saved);
  };
  const settle = async () => {
    await endEditing(workbook);
    await computed(api);
  };

  return {
    read: async () => {
      await settle();
      return snapshot();
    },
    view: () => sheetView(snapshot(), workbook.getActiveSheet().getSheetId(), workbook.getActiveRange()?.getA1Notation() ?? ""),
    peek: () => ({
      book: snapshot(),
      active: workbook.getActiveSheet().getSheetId(),
    }),
    restyle: (sheets) => restyle(univer, api, workbook, sheets),
    insertDraft: async ({ ops, dress }, worn) => {
      // 새 시트를 만드는 초안(page)은 있던 시트를 갈아입히지 않는다
      const from = dress && worn && dress !== worn && !ops.some(({ op }) => op === "page") ? LOOKS[worn] : null;
      const done = await putOps(univer, api, workbook, ops, from ?? (dress && LOOKS[dress]));
      const dressed = from ? dressedCells(snapshot(), from, LOOKS[dress!]).filter(({ cells }) => cells.length) : [];
      if (dressed.length) await restyle(univer, api, workbook, dressed);
      const at = edits;
      return {
        ...done,
        ...(from && { restyled: dressed.length > 0 }),
        undo: () => {
          if (edits !== at) return false;
          if (dressed.length) workbook.undo();
          if (ops.length) workbook.undo();
          return true;
        },
      };
    },
    tools,
    setDark: (dark) => api.toggleDarkMode(dark),
    dispose: () => {
      releaseFocus();
      releaseNames();
      listeners.forEach((listener) => listener.dispose());
      tools.dispose();
      // 엔진이 자기 React 뿌리를 지우므로, 바깥 화면이 그리는 중이 아닐 때 치운다
      setTimeout(() => {
        univer.dispose();
        root.remove();
      }, 0);
    },
  };
};
