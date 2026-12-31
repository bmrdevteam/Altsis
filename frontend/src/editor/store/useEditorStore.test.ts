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
          : Promise.resolve({ form: { title: "B", data: [] } })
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

describe("useEditorStore saveForm", () => {
  const block = (text: string) => ({ id: "f-a", type: "paragraph" as const, data: { text } });
  const open = async () => {
    await useEditorStore.getState().loadForm("f", { RForm: async () => ({ form: { title: "T", data: [block("처음")] } }) });
    useEditorStore.getState().updateBlockData("f-a", { text: "보낸 글" } as any);
  };

  it("저장하는 사이 쓴 글이 있으면 「저장 안 함」으로 남는다", async () => {
    await open();
    let finish: (v: any) => void = () => {};
    const saving = useEditorStore.getState().saveForm({ UForm: () => new Promise((r) => (finish = r)) });
    useEditorStore.getState().updateBlockData("f-a", { text: "그 뒤에 쓴 글" } as any);
    finish({});
    await saving;
    expect(useEditorStore.getState().getIsDirty()).toBe(true);
    expect(useEditorStore.getState().isSaving).toBe(false);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().getIsDirty()).toBe(false); // 되돌리면 저장한 내용이다
  });

  it("더 쓰지 않았으면 저장됨으로 바뀐다", async () => {
    await open();
    await useEditorStore.getState().saveForm({ UForm: async () => ({}) });
    expect(useEditorStore.getState().getIsDirty()).toBe(false);
    expect(useEditorStore.getState().lastSavedAt).not.toBeNull();
  });

  it("저장하는 사이 다른 양식을 열었으면 그 양식에 저장 표시를 하지 않는다", async () => {
    await open();
    let finish: (v: any) => void = () => {};
    const saving = useEditorStore.getState().saveForm({ UForm: () => new Promise((r) => (finish = r)) });
    await useEditorStore.getState().loadForm("g", { RForm: async () => ({ form: { title: "G", data: [block("다른 양식")] } }) });
    finish({});
    await saving;
    expect(useEditorStore.getState().lastSavedAt).toBeNull();
    expect(useEditorStore.getState().getIsDirty()).toBe(false);
  });

  it("양식을 열지 못하면 앞 양식을 남기지 않는다", async () => {
    await open();
    const alerted = jest.spyOn(window, "alert").mockImplementation(() => undefined);
    const logged = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const opened = await useEditorStore.getState().loadForm("g", { RForm: () => Promise.reject(new Error("없음")) });
    expect(opened).toBe(false);
    expect(alerted).toHaveBeenCalledTimes(1);
    const { formId, blocks, title, isLoading } = useEditorStore.getState();
    expect({ formId, blocks, title, isLoading }).toEqual({ formId: "", blocks: [], title: "", isLoading: true });
    alerted.mockRestore();
    logged.mockRestore();
  });
});

describe("useEditorStore merged cells", () => {
  it("합친 칸에 걸쳐 줄을 넣으면 함께 늘고, 되돌리면 돌아온다", () => {
    const id = freshTable();
    useEditorStore.getState().setCellSpan(id, { row: 0, col: 0 }, { rowSpan: 2 });
    useEditorStore.getState().addRow(id, 0);
    expect(tableOf().table[0][0].rowSpan).toBe(3);
    useEditorStore.getState().undo();
    expect(tableOf().table[0][0].rowSpan).toBe(2);
    useEditorStore.getState().removeRow(id, 0);
    expect(tableOf().table[0][0].rowSpan).toBe(1);
  });
});

describe("useEditorStore 다른 사람이 먼저 저장했을 때", () => {
  const block = (text: string) => ({ id: "f-a", type: "paragraph" as const, data: { text } });
  const refused = (contentTag: string) => ({ response: { status: 409, data: { message: "FORM_SAVED_ELSEWHERE", contentTag, userName: "시험관리자", savedAt: "2026-12-31T05:32:00Z" } } });
  const open = async () => {
    await useEditorStore.getState().loadForm("f", { RForm: async () => ({ form: { title: "T", contentTag: "처음", data: [block("처음")] } }) });
    useEditorStore.getState().updateBlockData("f-a", { text: "내 글" } as any);
  };

  it("연 내용의 표를 보내고, 거절되면 고친 것을 그대로 둔 채 알린다", async () => {
    await open();
    const UForm = jest.fn().mockRejectedValue(refused("남의 것"));
    await useEditorStore.getState().saveForm({ UForm });
    expect(UForm.mock.calls[0][0].data.baseTag).toBe("처음");
    expect(useEditorStore.getState().saveConflict).toEqual({ contentTag: "남의 것", userName: "시험관리자", savedAt: "2026-12-31T05:32:00Z" });
    expect(useEditorStore.getState().getIsDirty()).toBe(true);
    expect((useEditorStore.getState().blocks[0].data as any).text).toBe("내 글");
  });

  it("덮어쓰기는 알린 내용의 표로 보내고, 다음 저장은 새 표로 이어진다", async () => {
    await open();
    const UForm = jest.fn().mockRejectedValueOnce(refused("남의 것")).mockResolvedValue({ form: { contentTag: "새 것" } });
    await useEditorStore.getState().saveForm({ UForm });
    await useEditorStore.getState().overwriteSaved({ UForm });
    expect(UForm.mock.calls[1][0].data.baseTag).toBe("남의 것");
    expect(useEditorStore.getState().saveConflict).toBeNull();
    expect(useEditorStore.getState().getIsDirty()).toBe(false);
    await useEditorStore.getState().saveForm({ UForm });
    expect(UForm.mock.calls[2][0].data.baseTag).toBe("새 것");
  });

  it("사본으로 저장하면 고치던 내용이 사본에 가고, 사본 id를 준다", async () => {
    await open();
    await useEditorStore.getState().saveForm({ UForm: jest.fn().mockRejectedValue(refused("남의 것")) });
    const CCopyForm = jest.fn().mockResolvedValue({ form: { _id: "copy" } });
    expect(await useEditorStore.getState().saveAsCopy({ CCopyForm })).toBe("copy");
    expect(CCopyForm.mock.calls[0][0]).toEqual({ params: { _id: "f" }, data: { title: "T", data: [block("내 글")] } });
    expect(useEditorStore.getState().getIsDirty()).toBe(false);
    expect(useEditorStore.getState().saveConflict).toBeNull();
  });

  it("표를 주지 않는 곳(예전 서버, 템플릿 사본)에서는 보내지 않고 전처럼 저장한다", async () => {
    await useEditorStore.getState().loadForm("g", { RForm: async () => ({ form: { title: "T", data: [block("처음")] } }) });
    const UForm = jest.fn().mockResolvedValue({ form: {} });
    await useEditorStore.getState().saveForm({ UForm });
    expect("baseTag" in UForm.mock.calls[0][0].data).toBe(false);
  });
});
