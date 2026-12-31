/** 편집 화면의 표: 줄을 넣고 빼거나 되돌려도 칸마다 제 내용이 보이는지, 자판과 끌기가 제 칸에 닿는지 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import useEditorStore from "../../store/useEditorStore";
import InputPanel from "../../layout/sidebar/panels/InputPanel";
import TableBlock from "./TableBlock";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let box: HTMLElement;
const draw = (ui: ReactElement) => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
  act(() => root.render(ui));
};
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

const store = () => useEditorStore.getState();
const cell = (id: string, more = {}) => ({ id, type: "paragraph", data: { text: id }, ...more });
const table = (rows: object[][], id = "t") => ({ id, type: "table", data: { columns: rows[0].map(() => 1), table: rows } });
const open = (...blocks: object[]) => {
  const saved = JSON.stringify({ title: "T", blocks });
  useEditorStore.setState({
    ...JSON.parse(saved),
    mode: "edit",
    history: [saved],
    future: [],
    savedFingerprint: saved,
    isDirty: false,
    selectedBlockId: null,
    selectedCellPosition: null,
    selectedCellRange: null,
    isDraggingCells: false,
  });
};
const checkbox = () => box.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const cellAt = (r: number, c: number) => (store().blocks[0].data as any).table[r][c];

describe("체크 칸", () => {
  it("되돌리면 화면의 체크도 되돌아온다", () => {
    open(table([[cell("a", { type: "checkbox" })]]));
    draw(<TableBlock blockId="t" index={0} />);
    act(() => checkbox().click());
    expect(cellAt(0, 0).checked).toBe(true);
    act(() => store().undo());
    expect(checkbox().checked).toBe(false);
  });

  it("위의 줄을 지우면 남은 줄의 체크가 보인다", () => {
    open(table([[cell("a", { type: "checkbox", checked: true })], [cell("b", { type: "checkbox" })]]));
    draw(<TableBlock blockId="t" index={0} />);
    act(() => store().removeRow("t", 0));
    expect(checkbox().checked).toBe(false);
  });

  it("미리보기에서는 눌러도 양식이 바뀌지 않는다", () => {
    open(table([[cell("a", { type: "checkbox" }), cell("b", { type: "select", options: [{ id: "1", text: "가", value: "가" }] })]]));
    act(() => store().setMode("preview"));
    draw(<TableBlock blockId="t" index={0} />);
    act(() => checkbox().click());
    expect(store().isDirty).toBe(false);
    expect(box.querySelector("select")!.disabled).toBe(true);
  });
});

// 예전 양식에는 칸의 이름이 겹친 것도 있다
it.each(["b", "a"])("글 칸이 다루지 못하는 내용(목록)은 위의 줄을 지워도 그대로 있다 (칸 이름 %s)", (id) => {
  open(table([[cell("a")], [cell(id, { data: { text: "<ul><li>하나</li><li>둘</li></ul>" } })]]));
  draw(<TableBlock blockId="t" index={0} />);
  act(() => store().removeRow("t", 0));
  expect(box.querySelectorAll("li")).toHaveLength(2);
  expect(box.querySelector("[data-legacy-rich-text]")).not.toBeNull();
});

it.each([
  ["time", "input"],
  ["select", "select"],
])("%s 칸에서 방향키는 칸을 옮기지 않는다", (type, tag) => {
  open(table([[cell("a", { type }), cell("b")], [cell("c"), cell("d")]]));
  draw(<TableBlock blockId="t" index={0} />);
  act(() => store().selectCell({ row: 0, col: 0 }, "t"));
  for (const key of ["ArrowRight", "ArrowDown"]) {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    act(() => void box.querySelector(tag)!.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
  }
  expect(store().selectedCellPosition).toEqual({ row: 0, col: 0 });
});

it("칸을 끌어 고르다 다른 표로 넘어가면 앞 표의 범위를 그대로 둔다", () => {
  open(table([[cell("a")], [cell("b")]]), table([[cell("x")], [cell("y")], [cell("z")]], "t2"));
  draw(
    <>
      <TableBlock blockId="t" index={0} />
      <TableBlock blockId="t2" index={1} />
    </>
  );
  const enter = (from: string, to: string) =>
    act(() => void document.getElementById(from)!.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.getElementById(to) })));
  act(() => void document.getElementById("a")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
  enter("a", "b");
  enter("b", "z");
  expect(store().selectedCellRange).toEqual({ start: { row: 0, col: 0 }, end: { row: 1, col: 0 } });
});

it("입력 블록을 바꿔 고르면 필수 스위치가 그 블록의 것이다", () => {
  open({ id: "i1", type: "input", data: { required: true } }, { id: "i2", type: "input", data: {} });
  act(() => store().selectBlock("i1"));
  draw(<InputPanel />);
  expect(checkbox().checked).toBe(true);
  act(() => store().selectBlock("i2"));
  expect(checkbox().checked).toBe(false);
});
