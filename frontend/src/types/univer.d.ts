/**
 * 시트 엔진(Univer 0.25)에서 쓰는 만큼만 적은 타입.
 * 패키지의 타입 경로가 이 프로젝트의 TypeScript 4.9 설정(moduleResolution: node)으로는 풀리지 않는다.
 * 엔진을 부르는 곳은 활동 기록 시트(recordSheet/univerEngine.ts)와 시트 문서(components/sheetBook/bookEngine.ts·sheetDesk.ts)다.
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
    undoRedoStatus$: { subscribe(listener: () => void): { unsubscribe(): void } };
  }>;
  export const LifecycleService: TServiceKey<{ stage: number }>;
  export const mergeLocales: (...locales: object[]) => object;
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
  };
  type TRange = {
    getRange(): TUniverRange;
    getCellData(): TUniverCell | null;
    getCellDatas(): (TUniverCell | null)[][];
    getFormula(): string;
    /** 끌어 채워 나눠 쓴 수식도 칸마다 풀어 준다 */
    getFormulas(): string[][];
    getCellDataGrid(): (TUniverCell | null | undefined)[][];
    getCellStyleData(type?: "row" | "col" | "cell"): object | null;
    /** 줄·칸 번호 → 칸. 적은 속성만 바꾼다 */
    setValues(cells: Record<number, Record<number, TUniverCell>>): TRange;
    getRow(): number;
    getColumn(): number;
    getA1Notation(): string;
    activate(): unknown;
    setDataValidation(rule: unknown): unknown;
  };
  type TWorksheet = {
    getRange(row: number, column: number, rows?: number, columns?: number): TRange;
    getSheetId(): string;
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
  /** 칸에 쓰기 전의 값과 모양으로 되돌리는 것 */
  export const SetRangeValuesUndoMutationFactory: (accessor: object, params: object) => object;
}
declare module "@univerjs/preset-sheets-data-validation" {
  type TPreset = { plugins: (unknown | [unknown, unknown])[] };
  export const UniverSheetsDataValidationPreset: (config?: object) => TPreset;
}
declare module "@univerjs/*/locales/ko-KR" {
  const locale: object;
  export default locale;
}
declare module "@univerjs/*/locales/en-US" {
  const locale: object;
  export default locale;
}
