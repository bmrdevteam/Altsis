/** 고른 파일로 시작할 것: 형식마다 여는 형태와, 글로 옮기는 길 */
import { EDITOR_MODES } from "components/editorModes/editorModes";
import { acceptOf, modeOfFile, readDocStart } from "./docStart";

const mockRead = jest.fn();
jest.mock("hooks/useSourceFileAPI", () => ({ readDocumentFile: (file: File) => mockRead(file) }));

const file = (name: string, bytes: Uint8Array | string = "") => {
  const held = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  return Object.assign(new File([held as BlobPart], name), { arrayBuffer: async () => held.buffer });
};

test("파일마다 여는 형태가 있고, 고르는 창이 받는 것과 같다", () => {
  const modes = { "a.docx": "document", "a.HWP": "document", "a.hwpx": "document", "a.md": "document", "a.txt": "document", "a.xlsx": "sheet", "a.pptx": "slides", "a.htm": "site" };
  for (const [name, mode] of Object.entries(modes)) expect([name, modeOfFile({ name })]).toEqual([name, mode]);
  for (const name of ["a.doc", "a.png", "이름만"]) expect(modeOfFile({ name })).toBeNull();
  for (const extension of acceptOf(EDITOR_MODES).split(",")) expect(modeOfFile({ name: `a${extension}` })).not.toBeNull();
});

test("워드는 제목과 목록을, 한글은 글자를 살린다", async () => {
  mockRead.mockResolvedValueOnce({ html: "<h1>안내</h1><ul><li>물병</li></ul>" });
  expect(await readDocStart(file("현장학습.docx"))).toEqual({ importedMode: "document", importedTitle: "현장학습", importedMarkdown: "# 안내\n\n- 물병" });
  mockRead.mockResolvedValueOnce({ text: "1. 상담\n*중요*" });
  expect((await readDocStart(file("상담.hwp"))).importedMarkdown).toBe("1\\. 상담\n\n\\*중요\\*");
});

test("예전 윈도우의 한글로 적힌 글 파일도 깨지지 않는다", async () => {
  expect((await readDocStart(file("a.txt", new Uint8Array([0xb0, 0xa1])))).importedMarkdown).toBe("가");
  expect((await readDocStart(file("a.md", "# 제목"))).importedMarkdown).toBe("# 제목");
});
