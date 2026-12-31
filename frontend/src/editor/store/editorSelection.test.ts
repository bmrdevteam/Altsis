/** 고른 칸과 되돌리기가 어긋나지 않는지 */
import useEditorStore from "./useEditorStore";

const store = () => useEditorStore.getState();
const cell = (id: string, more = {}) => ({ id, type: "paragraph", data: { text: id }, ...more });
const open = (rows: object[][]) => {
  const blocks = [{ id: "t", type: "table", data: { columns: rows[0].map(() => 1), table: rows } }];
  const saved = JSON.stringify({ title: "T", blocks });
  useEditorStore.setState({ ...JSON.parse(saved), formId: "f", mode: "edit", history: [saved], future: [], savedFingerprint: saved, isDirty: false, isSaving: false });
  store().selectBlock(null);
};

it("표의 칸을 고른 채 블록을 넣으면 새 블록만 골라진다", () => {
  open([[cell("a")], [cell("b")]]);
  store().selectCell({ row: 1, col: 0 }, "t");
  store().addBlock({ blockType: "divider" });
  expect(store().selectedBlockId).toBe(store().blocks[1].id);
  expect(store().selectedCellPosition).toBeNull();
});

it("오른쪽 아래에서 끌어 골라 합쳐도 합친 칸이 골라져 있다", () => {
  open([[cell("a"), cell("b")], [cell("c"), cell("d")]]);
  store().selectBlock("t");
  store().selectCellRange({ start: { row: 1, col: 1 }, end: { row: 0, col: 0 } });
  store().setCellSpan("t", { row: 0, col: 0 }, { colSpan: 2 });
  expect(store().selectedCellPosition).toEqual({ row: 0, col: 0 });
});

it("줄을 지워 가려진 자리로 밀리면 그 자리를 덮은 칸을 고른다", () => {
  open([[cell("a", { rowSpan: 2 }), cell("b")], [cell("c"), cell("d")], [cell("e"), cell("f")]]);
  store().selectCell({ row: 2, col: 0 }, "t");
  store().removeRow("t", 2);
  expect(store().selectedCellPosition).toEqual({ row: 0, col: 0 });
});

it("데이터 연결 창의 저장은 한 번에 되돌아간다", () => {
  open([[cell("a", { type: "data", dataText: [] })]]);
  store().selectCell({ row: 0, col: 0 }, "t");
  store().saveDataConnection({ dataText: ["글"] }, { dataRepeat: { by: "s//evaluation", index: 0 } as any });
  expect(store().blocks[0].data).toMatchObject({ dataRepeat: { by: "s//evaluation" }, table: [[{ dataText: ["글"] }]] });
  store().undo();
  expect(store().isDirty).toBe(false);
});

describe("아직 기록하지 않은 글(쓰는 중)", () => {
  const type = (text: string) => {
    useEditorStore.setState((state) => void ((state.blocks[0].data as any).table[0][0].data.text = text));
    store().markDirty();
  };
  const text = () => (store().blocks[0].data as any).table[0][0].data.text;

  it("다시 실행해도 사라지지 않는다", () => {
    open([[cell("a")]]);
    store().updateCell("t", 0, 0, { data: { text: "b" } });
    store().undo();
    type("새 글");
    store().redo();
    expect(text()).toBe("새 글");
    store().undo();
    expect(text()).toBe("a");
  });

  it("되돌리면 그 글만 되돌아가고, 다시 실행하면 돌아온다", () => {
    open([[cell("a")]]);
    type("새 글");
    store().undo();
    expect(text()).toBe("a");
    store().redo();
    expect(text()).toBe("새 글");
  });
});

it("그림이 커서 서버가 받지 않으면 까닭을 알린다", async () => {
  open([[cell("a")]]);
  await store().saveForm({ UForm: () => Promise.reject({ response: { status: 413 } }) });
  expect(store().toast).toMatchObject({ type: "error", message: expect.stringContaining("너무 커서") });
  expect(store().isSaving).toBe(false);
});
