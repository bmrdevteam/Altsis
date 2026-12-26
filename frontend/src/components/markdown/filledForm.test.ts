/**
 * 학교 품의서 양식에 채운 기안문(서버 services/docForm)이 편집기에서 열고 다시 저장해도 양식·본문 표가 그대로인가(2026-12-26).
 * 견본은 서버 시험(backend/src/alter/eval/live/worlds/proposalForm.js)과 같은 꼴의 익명 양식이다.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const filled = readFileSync(join(__dirname, "__fixtures__", "filled-proposal.html"), "utf8");
const save = (content: string) => {
  const editor = new Editor({ extensions: createMarkdownExtensions({ editable: false }), content });
  try {
    return serializeEditorMarkdown(editor);
  } finally {
    editor.destroy();
  }
};
const cells = (html: string) =>
  [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("td, th")].map((cell) =>
    [...cell.childNodes].map((node) => (node.textContent || "").replace(/\s+/g, " ").trim()).join("|")
  );
const tables = (html: string) => new DOMParser().parseFromString(html, "text/html").querySelectorAll("table").length;

test("칸마다 글이 같고, 본문 안의 구입 내역 표도 표로 남는다", () => {
  const saved = save(filled);
  expect(tables(saved)).toBe(tables(filled));
  expect(tables(filled)).toBeGreaterThan(1);
  expect(cells(saved)).toEqual(cells(filled));
  expect(save(saved)).toBe(saved);
});
