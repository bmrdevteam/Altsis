import useEditorStore from "./useEditorStore";
import { TableBlockData } from "../types";

const tableOf = () =>
  useEditorStore.getState().blocks[0].data as TableBlockData;

function freshTable() {
  useEditorStore.setState({
    formId: "f",
    blocks: [],
    title: "T",
    history: [JSON.stringify({ title: "T", blocks: [] })],
    savedFingerprint: JSON.stringify({ title: "T", blocks: [] }),
    future: [],
    selectedBlockId: null,
    selectedCellPosition: null,
    selectedCellRange: null,
  });
  useEditorStore.getState().addBlock({ blockType: "table" }); // 2 rows x 3 cols
  return useEditorStore.getState().blocks[0].id;
}

describe("useEditorStore table structure", () => {
  it("addColumn keeps existing column ratios on their columns", () => {
    const id = freshTable();
    useEditorStore.getState().setCellColumn(id, 0, 5);
    useEditorStore.getState().addColumn(id, 0);
    expect(tableOf().columns).toEqual([5, 1, 1, 1]);
    expect(tableOf().table[0]).toHaveLength(4);
  });

  it("removeRow moves a selection past the end back onto the table", () => {
    const id = freshTable();
    useEditorStore.getState().selectCell({ row: 1, col: 2 }, id);
    useEditorStore.getState().removeRow(id, 1);
    expect(useEditorStore.getState().selectedCellPosition).toEqual({
      row: 0,
      col: 2,
    });
    expect(useEditorStore.getState().getSelectedCell()).not.toBeNull();
  });

  it("removeColumn moves a selection past the end back onto the table", () => {
    const id = freshTable();
    useEditorStore.getState().selectCell({ row: 0, col: 2 }, id);
    useEditorStore.getState().removeColumn(id, 2);
    expect(useEditorStore.getState().selectedCellPosition).toEqual({
      row: 0,
      col: 1,
    });
  });

  it("undo bumps externalRevision and keeps selection valid", () => {
    const id = freshTable();
    useEditorStore.getState().addRow(id, 1); // 3 rows
    useEditorStore.getState().selectCell({ row: 2, col: 0 }, id);
    const before = useEditorStore.getState().externalRevision;
    useEditorStore.getState().undo(); // back to 2 rows
    expect(useEditorStore.getState().externalRevision).toBe(before + 1);
    expect(tableOf().table).toHaveLength(2);
    expect(useEditorStore.getState().selectedCellPosition).toEqual({
      row: 1,
      col: 0,
    });
  });
});

describe("useEditorStore loadForm", () => {
  it("resets per-form state immediately and ignores a stale response", async () => {
    useEditorStore.setState({
      isLoading: false,
      mode: "preview",
      selectedBlockId: "old-block",
      title: "Old",
    });
    let resolveA: (v: any) => void = () => {};
    const FormAPI = {
      RForm: jest.fn(({ params }: any) =>
        params._id === "A"
          ? new Promise((r) => (resolveA = r))
          : Promise.resolve({ form: { title: "B", data: [] } }),
      ),
    };
    const loadA = useEditorStore.getState().loadForm("A", FormAPI);
    expect(useEditorStore.getState().isLoading).toBe(true);
    expect(useEditorStore.getState().mode).toBe("edit");
    expect(useEditorStore.getState().selectedBlockId).toBeNull();

    await useEditorStore.getState().loadForm("B", FormAPI);
    resolveA({ form: { title: "A", data: [] } });
    await loadA;
    expect(useEditorStore.getState().title).toBe("B");
    expect(useEditorStore.getState().formId).toBe("B");
  });
});

describe("useEditorStore dirty flag", () => {
  it("clears a stale dirty flag when nothing changed since the last save", () => {
    const blocks = [
      { id: "f-a", type: "paragraph" as const, data: { text: "x" } },
    ];
    useEditorStore.setState({
      title: "T",
      blocks,
      history: [JSON.stringify({ title: "T", blocks })],
      future: [],
      savedFingerprint: JSON.stringify({ title: "T", blocks }),
      isDirty: false,
    });
    useEditorStore.getState().markDirty(); // e.g. an input event that changed nothing
    expect(useEditorStore.getState().isDirty).toBe(true);
    useEditorStore.getState().saveSnapshot(); // blur / undo with nothing to record
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  it("keeps the flag when the content really differs from the save", () => {
    const blocks = [
      { id: "f-a", type: "paragraph" as const, data: { text: "x" } },
    ];
    useEditorStore.setState({
      title: "T",
      blocks,
      history: [JSON.stringify({ title: "T", blocks })],
      future: [],
      savedFingerprint: JSON.stringify({ title: "Other", blocks }),
      isDirty: true,
    });
    useEditorStore.getState().saveSnapshot();
    expect(useEditorStore.getState().isDirty).toBe(true);
  });
});

describe("useEditorStore title history", () => {
  function fresh() {
    const blocks = [
      { id: "f-a", type: "paragraph" as const, data: { text: "x" } },
    ];
    const fp = JSON.stringify({ title: "Old", blocks });
    useEditorStore.setState({
      title: "Old",
      blocks,
      history: [fp],
      future: [],
      savedFingerprint: fp,
      isDirty: false,
    });
  }

  it("setTitle can be undone and redone", () => {
    fresh();
    useEditorStore.getState().setTitle("New");
    expect(useEditorStore.getState().isDirty).toBe(true);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().title).toBe("Old");
    expect(useEditorStore.getState().isDirty).toBe(false);
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().title).toBe("New");
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it("undo steps back through title and block changes in order", () => {
    fresh();
    const s = useEditorStore.getState();
    s.setTitle("New");
    s.addBlock({ blockType: "divider" });
    s.undo(); // removes the divider, keeps the new title
    expect(useEditorStore.getState().title).toBe("New");
    expect(useEditorStore.getState().blocks).toHaveLength(1);
    s.undo(); // back to the old title
    expect(useEditorStore.getState().title).toBe("Old");
  });

  it("setting the same title records nothing", () => {
    fresh();
    useEditorStore.getState().setTitle("Old");
    expect(useEditorStore.getState().history).toHaveLength(1);
    expect(useEditorStore.getState().isDirty).toBe(false);
  });
});
