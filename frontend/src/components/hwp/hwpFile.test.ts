import { hwpBytes, hwpDraft, hwpFromBytes, hwpName, hwpToFile } from "./hwpFile";
import { makeHwp, openHwp } from "./hwpPages";

jest.mock("./hwpPages", () => ({ makeHwp: jest.fn(), openHwp: jest.fn() }));
const zip = new Uint8Array([0x50, 0x4b, 3, 4]);
const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]);
const close = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  (makeHwp as jest.Mock).mockResolvedValue(zip);
  (openHwp as jest.Mock).mockResolvedValue({ text: "글", html: async () => "<h1>안내</h1><table><tr><th>날</th></tr><tr><td>1</td></tr></table>", close });
});

it("저장하는 파일의 확장자는 내용의 형식을 따른다", async () => {
  expect(hwpName("공문", ole)).toBe("공문.hwp");
  expect(hwpName("공문", zip)).toBe("공문.hwpx");
  expect((await hwpToFile({ bytes: ole, text: "" }, "공문")).name).toBe("공문.hwp");
  expect((await hwpToFile({ text: "" }, "")).name).toBe("한글.hwpx");
});

it("글로 새 문서를 만들 때 제목의 크기와 목록이 남는다", async () => {
  await hwpBytes({ text: "", draft: "# 안내\n\n- 물병" });
  expect(makeHwp).toHaveBeenLastCalledWith(expect.stringMatching(/<p style="font-size:20pt"><b>안내<\/b><\/p>[\s\S]*<ul><li>물병<\/li><\/ul>/));
  await hwpBytes({ text: "", draft: " " });
  expect(makeHwp).toHaveBeenLastCalledWith("");
});

it("연 뒤에는 일꾼을 끝내고, 다른 형태로 옮길 때 표를 살린다", async () => {
  expect(await hwpFromBytes(zip.buffer)).toEqual({ bytes: zip, text: "글" });
  expect(close).toHaveBeenCalledTimes(1);
  expect(await hwpDraft({ bytes: zip, text: "글" })).toMatch(/^# 안내\n\n\| 날 \|/);
  expect(close).toHaveBeenCalledTimes(2);
});
