/**
 * 시트 엔진(Univer 0.25)에서 쓰는 만큼만 적은 타입.
 * 패키지의 타입 경로가 이 프로젝트의 TypeScript 4.9 설정(moduleResolution: node)으로는 풀리지 않는다.
 * 엔진을 부르는 곳은 활동 기록 시트(recordSheet/univerEngine.ts)와 시트 문서(components/sheetBook/bookEngine.ts·sheetDesk.ts·sheetTools.ts)다.
 */
declare module "@univerjs/core" {
  type TPlugin = unknown;
  export const LocaleType: { KO_KR: string; EN_US: string };
  export const LogLevel: { WARN: number };
  /** 엔진에 등록된 서비스를 찾는 열쇠. T는 찾은 서비스의 모양이다. */
  type TServiceKey<T> = { readonly __service?: T };
  /** 되돌리기 한 번에 하는 일 */
  export type IUndoRedoItem = { unitID: string; undoMutations: object[]; redoMutations: object[] };
  export const IUniverInstanceService: TServiceKey<{ focusUnit(unitId: string): void }>;
  export const IUndoRedoService: TServiceKey<{
    clearUndoRedo(unitId: string): void;
    pitchTopUndoElement(): IUndoRedoItem | null;
    pushUndoRedo(item: IUndoRedoItem): void;
    /** 놓을 때(dispose)까지 남는 되돌리기를 하나로 묶는다 */
    __tempBatchingUndoRedo(unitId: string): { dispose(): void };
    undoRedoStatus$: { subscribe(listener: (status: { undos: number; redos: number }) => void): { unsubscribe(): void } };
  }>;
  export const ICommandService: TServiceKey<{
    executeCommand(id: string, params?: object): Promise<unknown>;
    onCommandExecuted(listener: (command: { id: string; params?: object }) => void): { dispose(): void };
  }>;
  export const LifecycleService: TServiceKey<{ stage: number }>;
  export class Univer {
    constructor(config: object);
    registerPlugin(plugin: TPlugin, config?: unknown): void;
    __getInjector(): { get<T>(key: TServiceKey<T>): T };
    dispose(): void;
  }
}

declare module "@univerjs/core/lib/facade" {
  import type { Univer } from "@univerjs/core";
  export type TUniverRange = { startRow: number; startColumn: number; endRow: number; endColumn: number };
  export type TUniverCell = {
    v?: string | number | boolean | null;
    t?: number | null;
    f?: string | null;
    si?: string | null;
    p?: { body?: { dataStream?: string } } | null;
    s?: object | null;
    custom?: object | null;
  };
  type TRange = {
    getRange(): TUniverRange;
    getCellData(): TUniverCell | null;
    getCellDatas(): (TUniverCell | null)[][];
    getFormula(): string;
    /** 끌어 채워 나눠 쓴 수식도 칸마다 풀어 준다 */
    getFormulas(): string[][];
    getCellDataGrid(): (TUniverCell | null | undefined)[][];
    /** 줄·칸 번호 → 칸. 적은 속성만 바꾼다 */
    setValues(cells: Record<number, Record<number, TUniverCell>>): TRange;
    getRow(): number;
    getColumn(): number;
    getA1Notation(): string;
    activate(): unknown;
    setDataValidation(rule: unknown): unknown;
    getDataValidation(): { rule: object } | null | undefined;
    getNote(): object | null | undefined;
    getHeight(): number;
    getWidth(): number;
    getRawValues(): (string | number | boolean | null)[][];
    isPartOfMerge(): boolean;
    /** 종류는 엔진의 BorderType, 선은 0 없음·1 가는 줄 */
    setBorder(type: string, line: number, color?: string): unknown;
    setNumberFormat(pattern: string): unknown;
    sort(column: { column: number; ascending: boolean }): unknown;
  };
  type TWorksheet = {
    getRange(row: number, column: number, rows?: number, columns?: number): TRange;
    getRange(range: TUniverRange): TRange;
    getFreeze(): { xSplit: number; ySplit: number };
    hasHiddenGridLines(): boolean;
    getFilter(): { getRange(): TRange } | null;
    getZoom(): number;
    zoom(ratio: number): unknown;
    addConditionalFormattingRule(rule: object): unknown;
    getSheetId(): string;
    getSheet(): { getCellRaw(row: number, column: number): { s?: unknown } | null | undefined };
    /** 시트에 덧붙인 자료. 되돌리기에는 들지 않는다 */
    getCustomMetadata(): object | undefined;
    setCustomMetadata(custom: object): unknown;
    scrollToCell(row: number, column: number): unknown;
    getVisibleRange(): TUniverRange | null;
    setFreeze(freeze: { xSplit: number; ySplit: number; startRow: number; startColumn: number }): unknown;
    cancelFreeze(): unknown;
    getSheetName(): string;
    activate(): TWorksheet;
    getDataRange(): TRange;
    getMergedRanges(): TRange[];
    getMaxRows(): number;
    getMaxColumns(): number;
    setRowCount(count: number): unknown;
    setColumnCount(count: number): unknown;
    getColumnWidth(column: number): number;
    setColumnWidth(column: number, width: number): unknown;
    getRowHeight(row: number): number;
    setRowHeightsForced(start: number, count: number, height: number): unknown;
    setHiddenGridlines(hidden: boolean): unknown;
    setName(name: string): unknown;
    insertRowsBefore(at: number, count: number): unknown;
    deleteRows(at: number, count: number): unknown;
    insertColumnsBefore(at: number, count: number): unknown;
    deleteColumns(at: number, count: number): unknown;
  };
  type TWorkbook = {
    getId(): string;
    getWorkbook(): { getStyles(): { get(id: unknown): object | null | undefined } };
    getActiveSheet(): TWorksheet;
    getSheets(): TWorksheet[];
    getSheetByName(name: string): TWorksheet | null;
    insertSheet(name?: string, options?: { index?: number; sheet?: object }): TWorksheet;
    getActiveRange(): TRange | null;
    undo(): unknown;
    /** 지금 내용 전체. 여는 모양(createWorkbook)과 같다. */
    save(): object;
    customizeColumnHeader(config: object): void;
    customizeRowHeader(config: object): void;
    endEditingAsync(save?: boolean): Promise<boolean>;
    isCellEditing(): boolean;
  };
  type TValidation = {
    requireValueInList(values: string[], multiple?: boolean, showDropdown?: boolean): TValidation;
    setOptions(options: object): TValidation;
    build(): unknown;
  };
  export class FUniver {
    static newAPI(univer: Univer): FUniver;
    readonly Event: Record<string, string>;
    addEvent(event: string, listener: (params: any) => void): { dispose(): void };
    createWorkbook(data: object): TWorkbook;
    newDataValidation(): TValidation;
    /** 셈할 것이 없으면 0.5초 뒤에 끝나고, 시간을 넘기면 거절한다 */
    getFormula(): { onCalculationResultApplied(timeout?: number): Promise<void> };
    executeCommand(id: string, params?: object): Promise<unknown>;
    syncExecuteCommand(id: string, params?: object): unknown;
    toggleDarkMode(on: boolean): void;
    undo(): unknown;
    redo(): unknown;
  }
}

declare module "@univerjs/themes" {
  export const defaultTheme: Record<string, unknown>;
}

declare module "@univerjs/preset-sheets-core" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsCorePreset: (config: object) => TPreset;
  /** 엔진의 화면 부품을 이름으로 찾는 곳 */
  export const ComponentManager: { readonly __service?: { register(name: string, component: unknown): void; delete(name: string): void } };
  export const ILayoutService: { readonly __service?: { focus(): void } };
  /** 칸에 쓰기 전의 값과 모양으로 되돌리는 것 */
  export const SetRangeValuesUndoMutationFactory: (accessor: object, params: object) => object;
}
declare module "@univerjs/preset-sheets-data-validation" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsDataValidationPreset: (config?: object) => TPreset;
}
declare module "@univerjs/preset-sheets-note" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsNotePreset: () => TPreset;
}
declare module "@univerjs/preset-sheets-drawing" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsDrawingPreset: (config?: object) => TPreset;
  export const COMPONENT_IMAGE_POPUP_MENU: string;
  export type TImageMenu = { popup: { extraProps?: { menuItems?: { commandId: string }[] } } };
  export const ImagePopupMenu: (props: TImageMenu) => JSX.Element | null;
}
declare module "@univerjs/preset-sheets-find-replace" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsFindReplacePreset: (config?: object) => TPreset;
}
declare module "@univerjs/preset-sheets-filter" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsFilterPreset: (config?: object) => TPreset;
}
declare module "@univerjs/preset-sheets-conditional-formatting" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsConditionalFormattingPreset: (config?: object) => TPreset;
}
declare module "@univerjs/sheets-sort" {
  export const UniverSheetsSortPlugin: unknown;
}
declare module "@univerjs/sheets-sort/facade" {}
declare module "@univerjs/*/locales/ko-KR" {
  const locale: object;
  export default locale;
}
declare module "@univerjs/*/locales/en-US" {
  const locale: object;
  export default locale;
}
