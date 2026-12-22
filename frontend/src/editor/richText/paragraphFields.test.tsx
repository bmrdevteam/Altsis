import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import useEditorStore from "../store/useEditorStore";
import ParagraphBlock from "../blocks/ParagraphBlock";
import ParagraphCell from "../blocks/table/ParagraphCell";
import { ParagraphBlockData, TableBlockData } from "../types";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const render = (ui: ReactElement) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => root.render(ui));
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
};

const fresh = () =>
  useEditorStore.setState({
    formId: "f",
    blocks: [],
    title: "T",
    mode: "edit",
    isDirty: false,
    history: [JSON.stringify({ title: "T", blocks: [] })],
    savedFingerprint: JSON.stringify({ title: "T", blocks: [] }),
    future: [],
    selectedBlockId: null,
    selectedCellPosition: null,
    selectedCellRange: null,
  });

const editorIn = (container: HTMLElement) =>
  (container.querySelector('[contenteditable="true"]') as any).editor;

describe("양식 에디터 글 칸과 저장소", () => {
  let view: ReturnType<typeof render>;
  afterEach(() => view?.unmount());

  test("문단 블록: 쓴 글이 저장소에 들어가고 고쳤다고 표시된다", () => {
    fresh();
    useEditorStore.getState().addBlock({ blockType: "paragraph" });
    const block = useEditorStore.getState().blocks[0];
    view = render(<ParagraphBlock blockId={block.id} index={0} />);
    act(() => {
      editorIn(view.container).commands.insertContent("학생 이름");
    });
    const data = useEditorStore.getState().blocks[0].data as ParagraphBlockData;
    expect(data.text).toBe("학생 이름");
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  test("문단 블록: 저장된 글을 열기만 해서는 고쳤다고 표시되지 않는다", () => {
    fresh();
    useEditorStore.getState().addBlock({ blockType: "paragraph" });
    useEditorStore.setState((state) => {
      (state.blocks[0].data as ParagraphBlockData).text = "가<div>나</div>";
      state.isDirty = false;
    });
    const block = useEditorStore.getState().blocks[0];
    view = render(<ParagraphBlock blockId={block.id} index={0} />);
    const data = useEditorStore.getState().blocks[0].data as ParagraphBlockData;
    expect(data.text).toBe("가<div>나</div>");
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  test("표 칸: 쓴 글이 그 칸에 들어가고, 실행 취소가 화면에 반영된다", () => {
    fresh();
    useEditorStore.getState().addBlock({ blockType: "table" });
    const block = useEditorStore.getState().blocks[0];
    view = render(
      <table>
        <tbody>
          <tr>
            <td>
              <ParagraphCell blockId={block.id} blockIndex={0} row={0} column={1} />
            </td>
          </tr>
        </tbody>
      </table>
    );
    act(() => {
      editorIn(view.container).commands.insertContent("국어");
    });
    const cell = () =>
      (useEditorStore.getState().blocks[0].data as TableBlockData).table[0][1];
    expect(cell().data?.text).toBe("국어");

    act(() => {
      useEditorStore.getState().saveSnapshot();
      useEditorStore.getState().undo();
    });
    expect(cell().data?.text || "").toBe("");
    expect(view.container.querySelector('[contenteditable="true"]')?.textContent).toBe("");
  });
});
