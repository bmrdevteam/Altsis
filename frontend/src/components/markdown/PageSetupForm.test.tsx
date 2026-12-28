import { fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import type { Editor as ReactEditor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { documentPageSetup } from "./extensions/pageNodes";
import FootnoteDialog from "./FootnoteDialog";
import PageSetupForm from "./PageSetupForm";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

let editor: ReactEditor;
beforeEach(() => {
  editor = new Editor({ extensions: createMarkdownExtensions(), content: "본문" }) as ReactEditor;
});
afterEach(() => editor.destroy());

test("용지를 고르면 문서에 담기고, 머리글은 칸을 떠나거나 판을 닫을 때 담긴다", () => {
  const { unmount } = render(<PageSetupForm editor={editor} />);
  fireEvent.change(screen.getByLabelText("종이 방향"), { target: { value: "landscape" } });
  fireEvent.change(screen.getByLabelText("쪽 번호"), { target: { value: "none" } });
  fireEvent.change(screen.getByLabelText("머리글"), { target: { value: "별무리학교" } });
  expect(documentPageSetup(editor.state.doc).header).toBe("");
  fireEvent.blur(screen.getByLabelText("머리글"));
  fireEvent.change(screen.getByLabelText("바닥글"), { target: { value: "담당" } });
  unmount();
  expect(documentPageSetup(editor.state.doc)).toEqual({ landscape: true, margin: "normal", header: "별무리학교", footer: "담당", number: "none" });
});

test("각주를 넣고 고치고 지운다", () => {
  const close = jest.fn();
  editor.commands.setTextSelection(3);
  const { unmount } = render(<FootnoteDialog editor={editor} edit={null} onClose={close} />);
  expect(screen.getByRole("button", { name: "삽입" })).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: " 과학\n3쪽 " } });
  fireEvent.click(screen.getByRole("button", { name: "삽입" }));
  expect(serializeEditorMarkdown(editor)).toBe('본문<sup data-footnote="과학 3쪽"></sup>');
  unmount();
  render(<FootnoteDialog editor={editor} edit={{ pos: 3, text: "과학 3쪽" }} onClose={close} />);
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));
  expect(serializeEditorMarkdown(editor)).toBe("본문");
});
