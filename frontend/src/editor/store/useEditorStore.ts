import i18n from "i18n";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import useGenerateId from "../../hooks/useGenerateId";
import { ALERT_ERROR } from "../../hooks/useAPIv2";
import { dropIndexFor } from "../functions/blockDrag";
import { createDefaultChartData } from "../functions/chartData";
import { repeatAfterRowChange } from "../parser/tableRepeat";
import { BlockType, CellData, CellPosition, EditorBlock, EditorStore, FormType, TableBlockData } from "../types";

const generateId = useGenerateId;

/**
 * Serialized title + blocks. Used both as an undo snapshot and to compare
 * against the last save, so "dirty" is one string comparison.
 */
function contentFingerprint(title: string, blocks: EditorBlock[]) {
  return JSON.stringify({ title, blocks });
}

function parseSnapshot(snapshot: string): {
  title: string;
  blocks: EditorBlock[];
} {
  return JSON.parse(snapshot);
}

/** Dirty = differs from the last save (or nothing was ever loaded/saved). */
function differsFromSave(state: EditorStore, fingerprint: string) {
  return !state.savedFingerprint || fingerprint !== state.savedFingerprint;
}

function createDefaultCell(blockId: string): CellData {
  return {
    id: `${blockId}-${generateId(12)}`,
    type: "paragraph",
    data: { text: "" },
  };
}

function createDefaultTableData(
  blockId: string,
  rows = 2,
  cols = 3
): TableBlockData {
  const table: CellData[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: CellData[] = [];
    for (let c = 0; c < cols; c++) {
      row.push(createDefaultCell(blockId));
    }
    table.push(row);
  }
  return {
    columns: Array(cols).fill(1),
    table,
  };
}

/**
 * Keep the cell selection pointing at a cell that exists. Removing rows or
 * columns (or undo/redo) can leave it past the end of the table.
 */
function clampSelection(state: EditorStore) {
  if (!state.selectedBlockId) return;
  const block = state.blocks.find((b) => b.id === state.selectedBlockId);
  if (!block) {
    state.selectedBlockId = null;
    state.selectedCellPosition = null;
    state.selectedCellRange = null;
    return;
  }
  if (block.type !== "table") {
    state.selectedCellPosition = null;
    state.selectedCellRange = null;
    return;
  }
  const table = (block.data as TableBlockData).table ?? [];
  const pos = state.selectedCellPosition;
  if (pos) {
    if (table.length === 0) {
      state.selectedCellPosition = null;
    } else {
      const row = Math.min(pos.row, table.length - 1);
      const col = Math.min(pos.col, (table[row]?.length ?? 1) - 1);
      if (row !== pos.row || col !== pos.col) {
        state.selectedCellPosition = { row, col };
      }
    }
  }
  // A multi-cell range may now cover removed cells; drop it.
  state.selectedCellRange = null;
}

// Latest form requested by loadForm; older responses are ignored.
let loadingFormId: string | null = null;

const useEditorStore = create<EditorStore>()(
  immer((set, get) => ({
    // ========== State ==========
    formId: "",
    title: "",
    formType: "other" as FormType,
    mode: "edit",
    blocks: [],
    selectedBlockId: null,
    selectedCellPosition: null,
    selectedCellRange: null,
    isDraggingCells: false,
    draggingBlockId: null,
    dropTarget: null,
    history: [],
    future: [],
    maxHistory: 100,
    sidebarOpen: true,
    isModalOpen: false,
    isLoading: true,
    isSaving: false,
    savedFingerprint: "",
    isDirty: false,
    externalRevision: 0,
    lastSavedAt: null,
    toast: null,

    // ========== Initialization ==========
    loadForm: async (formId: string, FormAPI: any) => {
      loadingFormId = formId;
      // Reset per-form UI state so the previous form never shows while loading.
      set((state) => {
        state.isLoading = true;
        state.mode = "edit";
        state.selectedBlockId = null;
        state.selectedCellPosition = null;
        state.selectedCellRange = null;
        state.isDraggingCells = false;
        state.isModalOpen = false;
        state.lastSavedAt = null;
        state.history = [];
        state.future = [];
        state.isDirty = false;
        state.toast = null;
      });
      try {
        const { form } = await FormAPI.RForm({ params: { _id: formId } });
        if (loadingFormId !== formId) return;
        const blocks =
          Array.isArray(form.data) && form.data[0]?.id !== undefined
            ? form.data.filter((val: any) => val.id !== undefined)
            : [
                {
                  id: `${formId}-initialBlock`,
                  type: "paragraph" as BlockType,
                  data: { text: "" },
                },
              ];

        const title = form.title || "";
        set((state) => {
          state.formId = formId;
          state.title = title;
          state.formType = form.type || "other";
          state.blocks = blocks;
          state.isLoading = false;
          state.history = [contentFingerprint(title, blocks)];
          state.future = [];
          state.savedFingerprint = contentFingerprint(title, blocks);
          state.isDirty = false;
          state.toast = null;
          state.externalRevision += 1;
        });
      } catch (err) {
        if (loadingFormId !== formId) return;
        console.error("Failed to load form:", err);
        set((state) => {
          state.isLoading = false;
        });
        // 서버 오류가 아니면(내용을 펼치다 난 오류) 「알 수 없는 에러」 대신 실제 까닭을 보인다(#740).
        if (!(err as { response?: unknown })?.response && err instanceof Error) {
          alert(i18n.t("editor:form.openError", { message: err.message }));
          return;
        }
        ALERT_ERROR(err);
      }
    },

    saveForm: async (FormAPI: any) => {
      const { formId, title, blocks, isSaving } = get();
      if (isSaving) return;

      const trimmedTitle = title.trim();
      if (!trimmedTitle) {
        get().showToast(i18n.t("editor:form.titleBeforeSave"), "error");
        return;
      }

      set((state) => {
        state.isSaving = true;
        if (state.title !== trimmedTitle) {
          state.title = trimmedTitle;
        }
      });

      try {
        const saved = await FormAPI.UForm({
          params: { _id: formId },
          data: {
            title: trimmedTitle,
            data: blocks,
          },
        });
        if (saved === false) return; // 사본을 올리지 않고 돌아왔다(editorSource)
        get().markSaved();
      } catch (err) {
        console.error("Failed to save form:", err);
        ALERT_ERROR(err);
      } finally {
        set((state) => {
          state.isSaving = false;
        });
      }
    },

    showToast: (message, type = "success") => {
      set((state) => {
        state.toast = { message, type };
      });
    },

    clearToast: () => {
      set((state) => {
        state.toast = null;
      });
    },

    markSaved: () => {
      set((state) => {
        state.savedFingerprint = contentFingerprint(state.title, state.blocks);
        state.isDirty = false;
        state.lastSavedAt = Date.now();
      });
    },

    markDirty: () => {
      set((state) => {
        if (!state.isDirty) {
          state.isDirty = true;
        }
      });
    },

    getIsDirty: () => {
      const { isDirty, title, blocks, savedFingerprint } = get();
      if (isDirty) return true;
      if (!savedFingerprint) return false;
      return contentFingerprint(title, blocks) !== savedFingerprint;
    },
    // ========== Title ==========
    setTitle: (title: string) => {
      if (get().title === title) return;
      set((state) => {
        state.title = title;
      });
      get().saveSnapshot();
    },

    // ========== Mode ==========
    setMode: (mode) => {
      set((state) => {
        state.mode = mode;
      });
    },
    toggleMode: () => {
      set((state) => {
        state.mode = state.mode === "edit" ? "preview" : "edit";
      });
    },

    // ========== Sidebar ==========
    setSidebarOpen: (open: boolean) => {
      set((state) => {
        state.sidebarOpen = open;
      });
    },

    setModalOpen: (open: boolean) => {
      set((state) => {
        state.isModalOpen = open;
      });
    },

    // ========== Selection ==========
    selectBlock: (blockId) => {
      set((state) => {
        if (state.selectedBlockId !== blockId) {
          state.selectedCellPosition = null;
          state.selectedCellRange = null;
        }
        state.selectedBlockId = blockId;
      });
    },
    selectCell: (position, blockId) => {
      set((state) => {
        if (blockId !== undefined) {
          if (state.selectedBlockId !== blockId) {
            state.selectedCellPosition = null;
            state.selectedCellRange = null;
          }
          state.selectedBlockId = blockId;
        }
        state.selectedCellPosition = position;
        state.selectedCellRange = null;
      });
    },
    selectCellRange: (range) => {
      set((state) => {
        state.selectedCellRange = range;
        state.selectedCellPosition = range ? range.start : null;
      });
    },
    startCellDrag: (position, blockId) => {
      set((state) => {
        if (blockId !== undefined) {
          if (state.selectedBlockId !== blockId) {
            state.selectedCellPosition = null;
            state.selectedCellRange = null;
          }
          state.selectedBlockId = blockId;
        }
        state.isDraggingCells = true;
        state.selectedCellPosition = position;
        state.selectedCellRange = { start: position, end: position };
      });
    },
    updateCellDrag: (position) => {
      set((state) => {
        if (!state.isDraggingCells || !state.selectedCellRange) return;
        state.selectedCellRange = { start: state.selectedCellRange.start, end: position };
      });
    },
    endCellDrag: () => {
      set((state) => {
        state.isDraggingCells = false;
        if (state.selectedCellRange) {
          const { start, end } = state.selectedCellRange;
          if (start.row === end.row && start.col === end.col) {
            state.selectedCellRange = null;
          }
        }
      });
    },
    getSelectedCells: () => {
      const { selectedCellRange, selectedCellPosition } = get();
      if (!selectedCellRange) {
        return selectedCellPosition ? [selectedCellPosition] : [];
      }
      const minRow = Math.min(selectedCellRange.start.row, selectedCellRange.end.row);
      const maxRow = Math.max(selectedCellRange.start.row, selectedCellRange.end.row);
      const minCol = Math.min(selectedCellRange.start.col, selectedCellRange.end.col);
      const maxCol = Math.max(selectedCellRange.start.col, selectedCellRange.end.col);
      const cells: CellPosition[] = [];
      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          cells.push({ row: r, col: c });
        }
      }
      return cells;
    },
    updateSelectedCells: (blockId, data) => {
      const cells = get().getSelectedCells();
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          for (const pos of cells) {
            const cell = tableData.table?.[pos.row]?.[pos.col];
            if (cell) Object.assign(cell, data);
          }
        }
      });
      get().saveSnapshot();
    },

    // ========== Block Operations ==========
    addBlock: ({ blockType, insertAfterIndex, blockData }) => {
      const { formId } = get();
      const blockId = generateId(12);
      const id = `${formId}-${blockId}`;

      let data: any;
      if (blockData) {
        data = blockData;
      } else if (blockType === "table") {
        data = createDefaultTableData(blockId);
      } else if (blockType === "paragraph") {
        data = { text: "" };
      } else if (blockType === "divider") {
        data = {};
      } else if (blockType === "input") {
        data = { label: "", placeholder: "", required: false };
      } else if (blockType === "image") {
        data = { src: "", alt: "", width: 100, alignment: "center" };
      } else if (blockType === "chart") {
        data = createDefaultChartData();
      } else {
        data = { text: "" };
      }

      const block: EditorBlock = { id, type: blockType, data };

      set((state) => {
        if (
          insertAfterIndex !== undefined &&
          insertAfterIndex >= 0 &&
          insertAfterIndex <= state.blocks.length
        ) {
          state.blocks.splice(insertAfterIndex, 0, block);
        } else {
          state.blocks.push(block);
        }
        state.selectedBlockId = id;
      });
      get().saveSnapshot();
    },

    removeBlock: (blockId) => {
      set((state) => {
        const index = state.blocks.findIndex((b) => b.id === blockId);
        if (index >= 0) {
          state.blocks.splice(index, 1);
          if (state.selectedBlockId === blockId) {
            state.selectedBlockId = null;
            state.selectedCellPosition = null;
          }
        }
      });
      get().saveSnapshot();
    },

    moveBlock: (fromIndex, toIndex) => {
      set((state) => {
        if (
          fromIndex < 0 ||
          fromIndex >= state.blocks.length ||
          toIndex < 0 ||
          toIndex >= state.blocks.length
        ) {
          return;
        }
        const [block] = state.blocks.splice(fromIndex, 1);
        state.blocks.splice(toIndex, 0, block);
      });
      get().saveSnapshot();
    },

    startBlockDrag: (blockId) => {
      // Record any typing that has not been snapshotted yet, so the move is
      // its own undo step.
      get().saveSnapshot();
      set((state) => {
        state.draggingBlockId = blockId;
        state.dropTarget = null;
        state.selectedBlockId = blockId;
        state.selectedCellPosition = null;
        state.selectedCellRange = null;
      });
    },

    setDropTarget: (target) => {
      const current = get().dropTarget;
      if (
        current?.blockId === target?.blockId &&
        current?.position === target?.position
      ) {
        return; // dragover fires continuously; skip no-op updates
      }
      set((state) => {
        state.dropTarget = target;
      });
    },

    dropDraggedBlock: () => {
      const { draggingBlockId, dropTarget, blocks } = get();
      get().endBlockDrag();
      if (!draggingBlockId || !dropTarget) return;
      const from = blocks.findIndex((b) => b.id === draggingBlockId);
      const target = blocks.findIndex((b) => b.id === dropTarget.blockId);
      if (from < 0 || target < 0) return;
      const to = dropIndexFor(from, target, dropTarget.position);
      if (to !== null) get().moveBlock(from, to);
    },

    endBlockDrag: () => {
      set((state) => {
        state.draggingBlockId = null;
        state.dropTarget = null;
      });
    },

    duplicateBlock: (blockId) => {
      const state = get();
      const index = state.blocks.findIndex((b) => b.id === blockId);
      if (index < 0) return;

      const original = state.blocks[index];
      const blockData = JSON.parse(JSON.stringify(original.data));

      // Regenerate IDs for table cells
      if (original.type === "table" && blockData.table) {
        blockData.table = blockData.table.map((row: CellData[]) =>
          row.map((cell) => ({
            ...cell,
            id: `${generateId(12)}-${generateId(12)}`,
          }))
        );
      }

      state.addBlock({
        blockType: original.type,
        insertAfterIndex: index + 1,
        blockData,
      });
    },

    updateBlockData: (blockId, data) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block) {
          Object.assign(block.data, data);
        }
      });
      get().saveSnapshot();
    },

    // ========== Cell Operations ==========
    updateCell: (blockId, row, col, data) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          const cell = tableData.table?.[row]?.[col];
          if (cell) {
            Object.assign(cell, data);
          }
        }
      });
      get().saveSnapshot();
    },

    saveCell: (blockIndex, row, col, data) => {
      set((state) => {
        const block = state.blocks[blockIndex];
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          const cell = tableData.table?.[row]?.[col];
          if (cell) {
            Object.assign(cell, data);
          }
        }
      });
    },

    setCellColumn: (blockId, colIndex, ratio) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          if (tableData.columns) {
            tableData.columns[colIndex] = ratio;
          }
        }
      });
    },

    addRow: (blockId, afterRow) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          const colCount = tableData.table[0]?.length || 1;
          const newRow: CellData[] = Array.from({ length: colCount }, () => createDefaultCell(block.id));
          tableData.dataRepeat = repeatAfterRowChange(tableData, afterRow + 1, 1); // 반복 행이 밀리면 함께(#2495)
          tableData.table.splice(afterRow + 1, 0, newRow);
        }
      });
      get().saveSnapshot();
    },

    addColumn: (blockId, afterCol) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          tableData.columns.splice(afterCol + 1, 0, 1);
          for (const row of tableData.table) {
            row.splice(afterCol + 1, 0, createDefaultCell(block.id));
          }
        }
      });
      get().saveSnapshot();
    },

    insertColumnBefore: (blockId, beforeCol) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          tableData.columns.splice(beforeCol, 0, 1);
          for (const row of tableData.table) {
            row.splice(beforeCol, 0, createDefaultCell(block.id));
          }
        }
      });
      get().saveSnapshot();
    },

    removeRow: (blockId, row) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          if (tableData.table.length > 1) {
            tableData.dataRepeat = repeatAfterRowChange(tableData, row, -1);
            tableData.table.splice(row, 1);
          }
        }
        clampSelection(state);
      });
      get().saveSnapshot();
    },

    removeColumn: (blockId, col) => {
      set((state) => {
        const block = state.blocks.find((b) => b.id === blockId);
        if (block && block.type === "table") {
          const tableData = block.data as TableBlockData;
          if (tableData.table[0]?.length > 1) {
            tableData.columns.splice(col, 1);
            for (const row of tableData.table) {
              row.splice(col, 1);
            }
          }
        }
        clampSelection(state);
      });
      get().saveSnapshot();
    },

    // ========== Undo/Redo ==========
    saveSnapshot: () => {
      set((state) => {
        const snapshot = contentFingerprint(state.title, state.blocks);
        // Recomputing here also clears a stale markDirty (typed, then undone
        // back to the saved content).
        state.isDirty = differsFromSave(state, snapshot);

        const lastSnapshot = state.history[state.history.length - 1];
        if (snapshot === lastSnapshot) return; // nothing new to record

        state.history.push(snapshot);
        state.future = [];
        if (state.history.length > state.maxHistory) {
          state.history.shift();
        }
      });
    },

    undo: () => {
      set((state) => {
        if (state.history.length <= 1) return;
        const current = state.history.pop()!;
        state.future.push(current);
        const previous = state.history[state.history.length - 1];
        const { title, blocks } = parseSnapshot(previous);
        state.title = title;
        state.blocks = blocks;
        state.externalRevision += 1;
        clampSelection(state);
        state.isDirty = differsFromSave(state, previous);
      });
    },

    redo: () => {
      set((state) => {
        if (state.future.length === 0) return;
        const next = state.future.pop()!;
        state.history.push(next);
        const { title, blocks } = parseSnapshot(next);
        state.title = title;
        state.blocks = blocks;
        state.externalRevision += 1;
        clampSelection(state);
        state.isDirty = differsFromSave(state, next);
      });
    },

    // ========== Getters ==========
    getBlock: (blockId) => {
      return get().blocks.find((b) => b.id === blockId);
    },

    getBlockByIndex: (index) => {
      return get().blocks[index];
    },

    getBlockIndex: (blockId) => {
      return get().blocks.findIndex((b) => b.id === blockId);
    },

    getSelectedBlock: () => {
      const { blocks, selectedBlockId } = get();
      if (!selectedBlockId) return undefined;
      return blocks.find((b) => b.id === selectedBlockId);
    },

    getSelectedCell: () => {
      const { blocks, selectedBlockId, selectedCellPosition } = get();
      if (!selectedBlockId || !selectedCellPosition) return null;
      const block = blocks.find((b) => b.id === selectedBlockId);
      if (!block || block.type !== "table") return null;
      const tableData = block.data as TableBlockData;
      return (
        tableData.table?.[selectedCellPosition.row]?.[
          selectedCellPosition.col
        ] ?? null
      );
    },

    getCellColumn: (blockId, colIndex) => {
      const block = get().blocks.find((b) => b.id === blockId);
      if (block && block.type === "table") {
        const tableData = block.data as TableBlockData;
        return tableData.columns?.[colIndex] ?? 1;
      }
      return 1;
    },

    applyFormDraft: ({ title, blocks }) => {
      if (!Array.isArray(blocks) || blocks.length === 0) {
        return { applied: false };
      }
      set((state) => {
        const nextTitle = String(title || "").trim();
        if (nextTitle) state.title = nextTitle;
        state.blocks = blocks;
        state.selectedBlockId = null;
        state.selectedCellPosition = null;
        state.selectedCellRange = null;
        state.isDirty = true;
        state.externalRevision += 1;
      });
      get().saveSnapshot();
      return { applied: true };
    },
  }))
);

export default useEditorStore;
