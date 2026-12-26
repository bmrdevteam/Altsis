import type { TAltFormField } from "types/altForm";
import { editorOf, editorPatch, extraFilesOf, losesTemplate, startOf } from "./fieldEditor";

const xlsx = { originalName: "예산.xlsx", key: "a/forms/1.xlsx" };
const pdf = { originalName: "안내.pdf", key: "a/forms/2.pdf" };
const pptx = { originalName: "소개.pptx", key: "a/forms/4.pptx" };
const html = { originalName: "소개.html", key: "a/forms/3.html" };
const field = (extra: Partial<TAltFormField>) => ({ _id: "f", label: "보고서", type: "file", ...extra } as TAltFormField);

test("칸의 에디터를 읽는다", () => {
  expect(editorOf(field({ type: "docResponse" }))).toBe("document");
  expect(editorOf(field({ validation: { editor: "sheet" } }))).toBe("sheet");
  expect(editorOf(field({}))).toBeNull();
  expect(editorOf(field({ validation: { editor: "movie" } }))).toBeNull();
});

test("시작 원본은 그 모드를 쓰는 칸의 첫 파일이고, 나머지는 참고 자료다", () => {
  const free = field({ validation: { editor: "free" }, attachments: [pdf, xlsx, pptx, html] });
  expect(startOf(free, "sheet")).toBe(xlsx);
  expect(startOf(free, "slides")).toBe(pptx);
  expect(startOf(free, "site")).toBe(html);
  expect(extraFilesOf(free)).toEqual([pdf]);
  const site = field({ validation: { editor: "site" }, attachments: [xlsx, html] });
  expect(startOf(site, "sheet")).toBeNull();
  expect(extraFilesOf(site)).toEqual([xlsx]);
  const doc = field({ type: "docResponse", attachments: [xlsx] });
  expect(startOf(doc, "sheet")).toBeNull();
  expect(extraFilesOf(doc)).toEqual([xlsx]);
});

test("쓸 곳이 없어지는 템플릿이 있을 때만 새 칸을 만든다", () => {
  const written = field({ type: "docResponse", content: "# 양식" });
  expect(losesTemplate(field({ type: "docResponse", content: "  " }), "sheet")).toBe(false);
  expect(losesTemplate(written, "sheet")).toBe(true);
  expect(losesTemplate(written, "free")).toBe(false);
  expect(losesTemplate(field({ validation: { editor: "sheet" }, attachments: [xlsx] }), "document")).toBe(true);
});

test("에디터를 바꾸면 저장 모양이 바뀌고 다른 검사 값은 남는다", () => {
  expect(editorPatch(field({ type: "docResponse", content: "글" }), "free")).toEqual({ type: "file", validation: { editor: "free" }, content: "글" });
  expect(editorPatch(field({ validation: { editor: "sheet", maxFiles: 1 } }), "document")).toEqual({
    type: "docResponse",
    validation: { maxFiles: 1 },
    content: "",
  });
});
