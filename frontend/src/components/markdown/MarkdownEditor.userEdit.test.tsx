import { act, render, screen, waitFor } from "@testing-library/react";
import MarkdownEditor from "./MarkdownEditor";

jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern" }),
}));
jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const getEditor = (container: HTMLElement) =>
  (container.querySelector(".ProseMirror") as any)?.editor;

describe("MarkdownEditor onUserEdit", () => {
  test("불러온 값을 넣거나 변환할 때는 부르지 않고, 직접 고칠 때만 부른다", async () => {
    const onUserEdit = jest.fn();
    const onChange = jest.fn();
    const { container, rerender } = render(
      <MarkdownEditor value="" onChange={onChange} onUserEdit={onUserEdit} />
    );
    await waitFor(() => expect(getEditor(container)).toBeTruthy());
    expect(screen.getByRole("textbox", { name: "본문" })).toBe(container.querySelector(".ProseMirror"));

    // 서버에서 불러온 글이 들어옴(수식·유튜브 변환 포함)
    rerender(
      <MarkdownEditor
        value={"# 제목\n\n본문 $a+b$\n\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ"}
        onChange={onChange}
        onUserEdit={onUserEdit}
      />
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    const types: string[] = [];
    getEditor(container).state.doc.descendants((n: any) => {
      types.push(n.type.name);
    });
    expect(types).toEqual(expect.arrayContaining(["heading", "mathInline"]));
    expect(onUserEdit).not.toHaveBeenCalled();

    // 사용자가 글자를 넣음
    act(() => {
      getEditor(container).commands.insertContent("추가");
    });
    expect(onUserEdit).toHaveBeenCalled();
  });
});
