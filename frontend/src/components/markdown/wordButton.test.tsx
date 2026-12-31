import { act } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { filenameFromDisposition } from "./downloadDocument";
import WordButton from "./WordButton";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

describe("filenameFromDisposition", () => {
  test("UTF-8 이름을 먼저 읽는다", () => {
    expect(
      filenameFromDisposition(
        "attachment; filename=\"__.docx\"; filename*=UTF-8''%EC%95%88%EB%82%B4.docx"
      )
    ).toBe("안내.docx");
  });
  test("없으면 ASCII 이름, 그것도 없으면 빈 문자열", () => {
    expect(filenameFromDisposition('attachment; filename="a.docx"')).toBe(
      "a.docx"
    );
    expect(filenameFromDisposition(null)).toBe("");
  });
});

describe("WordButton", () => {
  let editor: Editor;
  const realFetch = global.fetch;

  beforeEach(() => {
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: "# 안내\n\n- 하나",
    });
    URL.createObjectURL = jest.fn(() => "blob:x");
    URL.revokeObjectURL = jest.fn();
  });
  afterEach(() => {
    editor.destroy();
    global.fetch = realFetch;
  });

  test("빈 글이면 파일을 만들지 않고 알린다(#2448)", async () => {
    editor.commands.clearContent();
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    render(<WordButton editor={editor} />);
    fireEvent.click(screen.getByText("Word"));
    expect(await screen.findByRole("alert")).toHaveTextContent("받을 내용이 없어요");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("문서를 블록으로 보내고 받은 파일을 내려받는다", async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'attachment; filename="a.docx"' },
      blob: async () => new Blob(["x"]),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    const click = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    render(<WordButton editor={editor} title="가정 통신문" />);
    await act(async () => {
      fireEvent.click(screen.getByText("Word"));
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/api/files/document-export");
    const body = JSON.parse(init.body);
    expect(body.title).toBe("가정 통신문");
    // 편집기가 붙인 끝 빈 문단은 보내지 않는다.
    expect(body.blocks.map((b: { type: string }) => b.type)).toEqual([
      "heading",
      "list",
    ]);
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  test("실패하면 서버가 준 문장을 보인다", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ message: "내려받을 내용이 없어요." }),
    }) as unknown as typeof fetch;

    render(<WordButton editor={editor} />);
    fireEvent.click(screen.getByText("Word"));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "내려받을 내용이 없어요."
      )
    );
    expect(screen.getByText("Word")).toBeTruthy();
  });

  test("서버에 닿지 못하면 그렇게 알린다", async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new Error("network")) as unknown as typeof fetch;
    render(<WordButton editor={editor} />);
    fireEvent.click(screen.getByText("Word"));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("서버에 닿지")
    );
  });
});
