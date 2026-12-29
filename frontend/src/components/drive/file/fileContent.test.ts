import { documentOfText, fileOfContent, readContent } from "./fileContent";
import { findLost, lostCodes, lostOfCodes, lostText } from "./lostParts";

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

it("뽑은 글의 기호는 문법이 아니라 글자로 남는다", () => {
  expect(documentOfText("# 제목\n\n- 하나 *둘* <b> A&B\n3. 셋\n  ---\n2026.12.26")).toBe(
    ["\\# 제목", "\\- 하나 \\*둘\\* \\<b\\> A&amp;B", "3\\. 셋", "\\---", "2026.12.26"].join("\n\n"),
  );
});

it("예전 윈도우의 한글 파일도 읽고, 저장은 이름을 지키며 UTF-8로 한다", async () => {
  // 「안녕」의 EUC-KR
  expect(await readContent("text", new Uint8Array([0xbe, 0xc8, 0xb3, 0xe7]).buffer)).toBe("안녕");
  const file = await fileOfContent("text", "안녕", "글.txt");
  expect([file.name, file.size]).toEqual(["글.txt", 6]);
});

describe("사라지는 내용", () => {
  it("문서는 머리 정보·주석·각주를 찾고, 코드 안의 것은 세지 않는다", async () => {
    const text = "---\ntitle: a\n---\n<!-- 하나 --> 글[^1]\n\n```html\n<!-- 코드 -->\n```\n`<!-- 코드 -->`\n\n[^1]: 각주";
    expect(await findLost("document", bytesOf(text))).toEqual([
      { kind: "header", count: 1 },
      { kind: "comment", count: 1 },
      { kind: "footnote", count: 1 },
    ]);
    expect(await findLost("document", bytesOf("그냥 글\n\n---\n\n줄"))).toEqual([]);
  });
  it("읽지 못한 시트는 확인하지 못했다고 한다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    expect((await findLost("sheet", bytesOf("엉뚱한 글"))).map(lostText)).toEqual(["확인하지 못한 내용"]);
  });
  it("버전 기록에 적고 되읽으며, 모르는 종류는 버린다", () => {
    expect(lostCodes([{ kind: "chart", count: 123456 }])).toEqual(["chart:99999"]);
    expect(lostOfCodes(["chart:2", "evil:1"]).map(lostText)).toEqual(["차트 2개"]);
  });
});
