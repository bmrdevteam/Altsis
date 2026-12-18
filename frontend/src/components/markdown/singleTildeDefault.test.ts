import { readFileSync } from "fs";
import { join } from "path";

describe("게시글·양식 보기의 물결표", () => {
  test("단일 물결표 취소선은 기본으로 끈다", () => {
    const viewer = readFileSync(join(__dirname, "MarkdownViewer.tsx"), "utf8");
    expect(viewer).toContain("singleTilde = false,");
    expect(viewer).toContain("[remarkGfm, { singleTilde }]");
  });
});
