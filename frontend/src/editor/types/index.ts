// =====================================================
// Editor Type Definitions
// =====================================================

import type { DataRepeatConfig, FilterConfig, OrderConfig, TSubjectItemEmpty } from "./dataConnection";

export * from "./dataConnection";

// Block types
export type BlockType =
  | "paragraph"
  | "table"
  | "divider"
  | "input"
  | "image"
  | "timetable"
  | "dataTable"
  | "chart";

// Cell types
export type CellType =
  | "paragraph"
  | "data"
  | "time"
  | "timeRange"
  | "checkbox"
  | "input"
  | "select"
  | "file";

// Form types
export type FormType = "timetable" | "syllabus" | "print" | "other";

// =====================================================
// Style-related types
// =====================================================

export type TextAlign = "left" | "center" | "right";

export type BorderStyle =
  | "solid"
  | "dotted"
  | "dashed"
  | "double"
  | "groove"
  | "ridge"
  | "inset"
  | "outset"
  | "none"
  | "hidden";

export interface StyleProps {
  fontSize?: string;
  fontFamily?: string;
  fontWeight?: number;
  textAlign?: TextAlign;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: BorderStyle | string;
  borderRadius?: string;
  backgroundColor?: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
}

// =====================================================
// Cell types
// =====================================================

export interface SelectOption {
  id: string;
  text: string;
  value: string;
}

export type DataTextElement =
  | string
  | { tag: "DATA"; location: string }
  | { tag: "BR" };

export interface CellData extends StyleProps {
  id: string;
  type: CellType;
  data?: { text?: string };
  align?: TextAlign;
  isHeader?: boolean;
  colSpan?: number;
  rowSpan?: number;
  // Display label for input/checkbox/select (optional). Storage key is always `id`.
  name?: string;
  checked?: boolean;
  timeRangeStart?: string;
  timeRangeEnd?: string;
  timeRangeDisplayText?: string;
  // input
  placeholder?: string;
  required?: boolean;
  // select
  options?: SelectOption[];
  // data
  dataText?: DataTextElement[];
  // file: "any" = 모든 파일, "image" = 이미지만
  fileAccept?: "any" | "image";
  // file: 셀 하나에 첨부할 수 있는 최대 개수 (기본 5)
  maxFiles?: number;
}

// =====================================================
// Block data types
// =====================================================

export interface ParagraphBlockData {
  text?: string;
  fontSize?: string;
  fontWeight?: number;
  fontFamily?: string;
  textAlign?: TextAlign;
  width?: number;
}

export interface TableBlockData extends StyleProps {
  columns: number[];
  table: CellData[][];
  width?: number;
  align?: string;
  // Data connection
  dataRepeat?: DataRepeatConfig;
  dataFilter?: FilterConfig[];
  dataOrFilter?: FilterConfig[];
  dataCellFilter?: FilterConfig[];
  dataOrder?: OrderConfig[];
  subjectItemEmpty?: TSubjectItemEmpty;
  /** 표 전체에 고른 칸 배경 그림. 칸이 backgroundImage를 갖지 않으면 이것을 쓴다. */
  cellsImage?: string;
}

export interface DividerBlockData {
  width?: number;
}

export interface InputBlockData {
  name?: string;
  label?: string;
  placeholder?: string;
  required?: boolean;
  fontSize?: string;
  fontWeight?: number;
  width?: number;
}

export interface ImageBlockData {
  src?: string;
  alt?: string;
  width?: number;
  alignment?: TextAlign;
  /** 너비를 줄인 블록도 정렬대로 놓는다. 예전 양식에는 없다(functions/blockLook.ts). */
  placed?: boolean;
  caption?: string;
}

export interface DataTableBlockData {
  dataTableFrom?: string;
  dataTableColumns?: number[];
  dataTableHeaders?: string[];
  dataTableBody?: string[];
  width?: number;
}

export interface TimeTableBlockData {
  width?: number;
}

// Chart block: draws one student's data (same sources as table repeat)
export type ChartType =
  | "bar"
  | "barHorizontal"
  | "barStacked"
  | "line"
  | "area"
  | "pie"
  | "donut"
  | "radar";

/** How rows that share a category are combined into one value */
export type ChartAggregate = "avg" | "sum" | "max" | "min" | "count";

export type ChartSort = "original" | "label" | "valueDesc" | "valueAsc";

/** default: 8 distinct hues; blue / gray: one-hue steps (max 4) */
export type ChartPalette = "default" | "blue" | "gray";

export type ChartHeight = "small" | "medium" | "large";

/** none: no numbers on marks; auto: only end/peak values; all: every mark */
export type ChartValueLabels = "none" | "auto" | "all";

export interface ChartSeriesConfig {
  /** Field in each data row holding the number */
  field: string;
  /** Name shown in legend/tooltip; defaults to the field */
  label?: string;
}

export interface ChartBlockData {
  width?: number;
  title?: string;
  chartType: ChartType;
  /** Same path format as table repeat: "schoolId//evaluation" or "schoolId//archive//label" */
  source: string;
  /** Field whose values become the categories (x axis / slices / spokes) */
  categoryField: string;
  series: ChartSeriesConfig[];
  aggregate: ChartAggregate;
  /** Rows must match every filter (AND) */
  filters: FilterConfig[];
  sort: ChartSort;
  palette: ChartPalette;
  height: ChartHeight;
  valueLabels: ChartValueLabels;
  showLegend: boolean;
  showGrid: boolean;
  smooth: boolean;
  /** Also print the numbers as a table under the chart */
  showTable: boolean;
  unit?: string;
  /** Fixed value-axis range (e.g. 0–100 for scores); empty = automatic */
  min?: number;
  max?: number;
}

export type BlockData =
  | ParagraphBlockData
  | TableBlockData
  | DividerBlockData
  | InputBlockData
  | ImageBlockData
  | DataTableBlockData
  | TimeTableBlockData
  | ChartBlockData;

// =====================================================
// Editor block
// =====================================================

export interface EditorBlock {
  id: string;
  type: BlockType;
  data: BlockData;
}

// =====================================================
// Editor store types
// =====================================================

export interface CellPosition {
  row: number;
  col: number;
}

export interface CellRange {
  start: CellPosition;
  end: CellPosition;
}

export interface EditorState {
  // Metadata
  formId: string;
  title: string;
  formType: FormType;

  // Mode
  mode: "edit" | "preview";

  // Block data
  blocks: EditorBlock[];

  // Selection state
  selectedBlockId: string | null;
  selectedCellPosition: CellPosition | null;
  selectedCellRange: CellRange | null;
  isDraggingCells: boolean;
  /** Block being dragged by its handle, if any */
  draggingBlockId: string | null;
  /** Where the dragged block would land if dropped now */
  dropTarget: { blockId: string; position: "before" | "after" } | null;

  // Undo/Redo
  history: string[];
  future: string[];
  maxHistory: number;

  // UI state
  sidebarOpen: boolean;
  /** True while an editor modal/popup is open (hides InlineToolbar, etc.) */
  isModalOpen: boolean;

  // Loading
  isLoading: boolean;
  isSaving: boolean;

  /** Fingerprint of last loaded/saved title+blocks for dirty checking */
  savedFingerprint: string;
  /** True when title/blocks differ from last save */
  isDirty: boolean;
  /**
   * Bumped whenever blocks are replaced from outside the user's typing
   * (undo/redo, load, Alter draft). Editable components resync their DOM
   * on change even while focused.
   */
  externalRevision: number;
  /** When this session last saved successfully (ms epoch); null if not yet */
  lastSavedAt: number | null;
  /** Non-blocking editor feedback */
  toast: { message: string; type: "success" | "error" } | null;
}

export interface EditorActions {
  // Initialization
  /** 양식을 연다. 열지 못했으면 false. */
  loadForm: (formId: string, FormAPI: any) => Promise<boolean>;
  saveForm: (FormAPI: any) => Promise<void>;

  // Title
  setTitle: (title: string) => void;

  // Mode
  setMode: (mode: "edit" | "preview") => void;
  toggleMode: () => void;

  // Sidebar
  setSidebarOpen: (open: boolean) => void;
  setModalOpen: (open: boolean) => void;

  // Feedback / dirty
  showToast: (message: string, type?: "success" | "error") => void;
  clearToast: () => void;
  /** 저장했다고 적는다. sent는 서버에 보낸 내용이라, 그 뒤에 쓴 것이 있으면 「저장 안 함」으로 남는다. */
  markSaved: (sent: string) => void;
  markDirty: () => void;
  getIsDirty: () => boolean;

  // Selection
  selectBlock: (blockId: string | null) => void;
  selectCell: (position: CellPosition | null, blockId?: string) => void;
  selectCellRange: (range: CellRange | null) => void;
  startCellDrag: (position: CellPosition, blockId?: string) => void;
  updateCellDrag: (position: CellPosition) => void;
  endCellDrag: () => void;
  getSelectedCells: () => CellPosition[];
  updateSelectedCells: (blockId: string, data: Partial<CellData>) => void;

  // Block operations
  addBlock: (params: {
    blockType: BlockType;
    insertAfterIndex?: number;
    blockData?: any;
  }) => void;
  removeBlock: (blockId: string) => void;
  moveBlock: (fromIndex: number, toIndex: number) => void;
  startBlockDrag: (blockId: string) => void;
  setDropTarget: (
    target: { blockId: string; position: "before" | "after" } | null
  ) => void;
  /** Move the dragged block to dropTarget (if any) and end the drag. */
  dropDraggedBlock: () => void;
  endBlockDrag: () => void;
  duplicateBlock: (blockId: string) => void;
  updateBlockData: (blockId: string, data: Partial<BlockData>) => void;

  // Cell operations
  updateCell: (
    blockId: string,
    row: number,
    col: number,
    data: Partial<CellData>
  ) => void;
  saveCell: (
    blockIndex: number,
    row: number,
    col: number,
    data: Partial<CellData>
  ) => void;
  setCellColumn: (blockId: string, colIndex: number, ratio: number) => void;
  addRow: (blockId: string, afterRow: number) => void;
  addColumn: (blockId: string, afterCol: number) => void;
  insertColumnBefore: (blockId: string, beforeCol: number) => void;
  removeRow: (blockId: string, row: number) => void;
  removeColumn: (blockId: string, col: number) => void;
  /** 칸을 합치거나 나눈다. 합친 수는 왼쪽 위 칸에만 둔다. */
  setCellSpan: (blockId: string, at: CellPosition, span: { rowSpan?: number; colSpan?: number }) => void;

  // Undo/Redo
  undo: () => void;
  redo: () => void;
  saveSnapshot: () => void;

  // Getters
  getBlock: (blockId: string) => EditorBlock | undefined;
  getBlockByIndex: (index: number) => EditorBlock | undefined;
  getBlockIndex: (blockId: string) => number;
  getSelectedBlock: () => EditorBlock | undefined;
  getSelectedCell: () => CellData | null;
  getCellColumn: (blockId: string, colIndex: number) => number;

  applyFormDraft: (next: {
    title: string;
    blocks: EditorBlock[];
  }) => { applied: boolean };
}

export type EditorStore = EditorState & EditorActions;

// =====================================================
// Component prop types
// =====================================================

export interface BlockProps {
  blockId: string;
  index: number;
}

export interface CellProps {
  blockId: string;
  blockIndex: number;
  row: number;
  column: number;
}

export interface SidebarPanelProps {
  blockId: string;
}
