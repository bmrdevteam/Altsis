import { DriveAPI } from "hooks/useDriveAPI";
import { publishStart } from "./asDocument";

jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: { RContent: jest.fn(), RText: jest.fn(), RHtml: jest.fn() } }));
const api = DriveAPI as unknown as Record<string, jest.Mock>;

const start = (name: string, size = 10) => publishStart({ id: "i1", kind: "file", name, ext: name.split(".").pop() ?? "", size });
const bytes = (text: string) => new TextEncoder().encode(text).buffer;

beforeEach(() => jest.clearAllMocks());

it("워드는 제목·목록·표를 살린 문서로 시작한다", async () => {
  api.RHtml.mockResolvedValue("<h1>계획</h1><ul><li>버스</li></ul><table><tr><th>날</th><th>곳</th></tr><tr><td>1</td><td>과학관</td></tr></table>");
  const made = await start("현장학습.docx");
  expect(made).toMatchObject({ importedMode: "document", importedTitle: "현장학습" });
  expect(made.importedMarkdown).toMatch(/^# 계획\n\n- 버스\n\n\| 날 \| 곳 \|/);
});

it("문서는 그대로, 글 파일은 글자가 문법으로 읽히지 않게 옮긴다", async () => {
  api.RContent.mockResolvedValue(bytes("# 제목\n\n**굵게**"));
  expect((await start("안내.md")).importedMarkdown).toBe("# 제목\n\n**굵게**");
  expect((await start("안내.txt")).importedMarkdown).toBe("\\# 제목\n\n\\*\\*굵게\\*\\*");
});

it("시트·발표·한글·홈페이지는 그 모드의 원본 파일로 시작한다", async () => {
  api.RContent.mockResolvedValue(bytes("x"));
  expect(await start("예산.xlsx")).toMatchObject({ importedMode: "sheet", importedTitle: "예산", importedFile: expect.objectContaining({ name: "예산.xlsx" }) });
  expect(await start("공문.hwpx")).toMatchObject({ importedMode: "hwp", importedFile: expect.objectContaining({ name: "공문.hwpx" }) });
});

it("PDF는 글자만 옮긴다", async () => {
  api.RText.mockResolvedValue({ text: "가\n나", cut: false });
  expect((await start("공문.pdf")).importedMarkdown).toBe("가\n\n나");
});
