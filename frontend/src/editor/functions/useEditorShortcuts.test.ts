import useEditorStore from "../store/useEditorStore";
import { handleEditorKeyDown } from "./useEditorShortcuts";

const FormAPI = { UForm: jest.fn().mockResolvedValue({}) };

function press(
  key: string,
  opts: { meta?: boolean; shift?: boolean; target?: Element } = {}
) {
  const e = new KeyboardEvent("keydown", {
    key,
    metaKey: !!opts.meta,
    shiftKey: !!opts.shift,
    cancelable: true,
  });
  Object.defineProperty(e, "target", { value: opts.target ?? document.body });
  handleEditorKeyDown(e, FormAPI);
  return e;
}

const ids = () => useEditorStore.getState().blocks.map((b) => b.id);

function setup(selectIndex: number | null = 1) {
  useEditorStore.setState({
    formId: "f",
    blocks: [],
    title: "T",
    history: [JSON.stringify({ title: "T", blocks: [] })],
    savedFingerprint: JSON.stringify({ title: "T", blocks: [] }),
    future: [],
    mode: "edit",
    isModalOpen: false,
    selectedBlockId: null,
    selectedCellPosition: null,
    selectedCellRange: null,
  });
  const s = useEditorStore.getState();
  s.addBlock({ blockType: "paragraph" });
  s.addBlock({ blockType: "divider" });
  s.addBlock({ blockType: "paragraph" });
  const all = ids();
  s.selectBlock(selectIndex === null ? null : all[selectIndex]);
  return all;
}

function editable() {
  const el = document.createElement("div");
  el.contentEditable = "true";
  // jsdom does not implement isContentEditable
  Object.defineProperty(el, "isContentEditable", { value: true });
  document.body.appendChild(el);
  return el;
}

describe("block shortcuts", () => {
  it("Delete removes the selected block and selects the next one", () => {
    const [a, b, c] = setup(1);
    const e = press("Delete");
    expect(e.defaultPrevented).toBe(true);
    expect(ids()).toEqual([a, c]);
    expect(useEditorStore.getState().selectedBlockId).toBe(c);
    expect(b).toBeDefined();
  });

  it("Backspace on the last block selects the new last block", () => {
    const [a, b] = setup(2);
    press("Backspace");
    expect(ids()).toEqual([a, b]);
    expect(useEditorStore.getState().selectedBlockId).toBe(b);
  });

  it("Delete while typing in text does not remove the block", () => {
    setup(0);
    const e = press("Delete", { target: editable() });
    expect(e.defaultPrevented).toBe(false);
    expect(ids()).toHaveLength(3);
  });

  it("Delete in a sidebar input does not remove the block", () => {
    setup(1);
    press("Delete", { target: document.createElement("input") });
    expect(ids()).toHaveLength(3);
  });

  it("Delete with a table cell selected does not remove the block", () => {
    setup(1);
    useEditorStore.setState({ selectedCellPosition: { row: 0, col: 0 } });
    press("Delete");
    expect(ids()).toHaveLength(3);
  });

  it("does nothing in preview mode or with a popup open", () => {
    setup(1);
    useEditorStore.setState({ mode: "preview" });
    press("Delete");
    useEditorStore.setState({ mode: "edit", isModalOpen: true });
    press("Delete");
    expect(ids()).toHaveLength(3);
  });

  it("Cmd+D duplicates the selected block right after it", () => {
    const [a, b, c] = setup(1);
    const e = press("d", { meta: true });
    expect(e.defaultPrevented).toBe(true);
    const now = ids();
    expect(now).toHaveLength(4);
    expect([now[0], now[1], now[3]]).toEqual([a, b, c]);
    expect(useEditorStore.getState().selectedBlockId).toBe(now[2]);
  });

  it("Cmd+Shift+Arrow moves the block and stops at the edges", () => {
    const [a, b, c] = setup(1);
    press("ArrowUp", { meta: true, shift: true });
    expect(ids()).toEqual([b, a, c]);
    press("ArrowUp", { meta: true, shift: true });
    expect(ids()).toEqual([b, a, c]);
    press("ArrowDown", { meta: true, shift: true });
    press("ArrowDown", { meta: true, shift: true });
    expect(ids()).toEqual([a, c, b]);
  });

  it("Esc clears the selection when not typing", () => {
    setup(1);
    press("Escape");
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it("Esc while typing leaves the text but keeps the block selected", () => {
    const [a] = setup(0);
    const el = editable();
    el.focus();
    press("Escape", { target: el });
    expect(document.activeElement).not.toBe(el);
    expect(useEditorStore.getState().selectedBlockId).toBe(a);
  });

  it("each block shortcut can be undone", () => {
    const before = setup(1);
    press("Delete");
    press("z", { meta: true });
    expect(ids()).toEqual(before);
  });

  it("창이 떠 있으면 그 뒤의 양식을 되돌리지 않는다", () => {
    const before = setup(1);
    useEditorStore.setState({ isModalOpen: true });
    expect(press("z", { meta: true }).defaultPrevented).toBe(false);
    expect(press("z", { meta: true, shift: true }).defaultPrevented).toBe(false);
    expect(ids()).toEqual(before);
  });

  it("글자를 짓는 중에 저장을 누르면 글자를 마친 뒤 저장한다", () => {
    jest.useFakeTimers();
    setup(0);
    useEditorStore.setState({ isSaving: false });
    FormAPI.UForm.mockClear();
    const el = editable();
    el.tabIndex = 0; // jsdom은 글 칸만으로는 포커스를 주지 않는다
    el.focus();
    el.addEventListener("blur", () => el.dispatchEvent(new Event("compositionend")));
    const e = new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true, isComposing: true });
    Object.defineProperty(e, "target", { value: el });
    handleEditorKeyDown(e, FormAPI);
    expect(e.defaultPrevented).toBe(true);
    expect(FormAPI.UForm).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(FormAPI.UForm).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(el);
    jest.useRealTimers();
  });

  it("한글 자판에서도 글쇠의 자리로 읽는다", () => {
    setup(0);
    FormAPI.UForm.mockClear();
    const e = new KeyboardEvent("keydown", { key: "ㄴ", code: "KeyS", ctrlKey: true, cancelable: true });
    Object.defineProperty(e, "target", { value: document.body });
    handleEditorKeyDown(e, FormAPI);
    expect(e.defaultPrevented).toBe(true);
  });
});
