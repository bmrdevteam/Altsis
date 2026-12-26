import { documentExtension, documentText } from "../../src/utils/documentText.js";

describe("올린 문서에서 글 꺼내기", () => {
  test("확장자를 먼저 보고, 이름에 확장자가 없을 때만 mime을 본다", () => {
    expect(documentExtension("공문.HWP", "application/octet-stream")).toBe("hwp");
    expect(documentExtension("지침.md", "")).toBe("md");
    expect(documentExtension("규정", "application/pdf")).toBe("pdf");
    expect(documentExtension("그림.exe", "text/plain")).toBe("");
    expect(documentExtension("모름", "application/octet-stream")).toBe("");
  });

  test("마크다운과 CSV를 글로 읽는다", async () => {
    expect(await documentText(Buffer.from("# 제목\n내용\n"), { name: "a.md" })).toBe("# 제목\n내용");
    expect(await documentText(Buffer.from([0xb0, 0xa1, 0x2c, 0x31]), { name: "a.csv" })).toBe("가,1"); // 엑셀이 저장한 CP949
  });

  test("이진 파일을 글자로 읽지 않는다: HWP가 아니면 오류, 모르는 형식은 빈 글자", async () => {
    await expect(documentText(Buffer.from("가짜"), { name: "a.hwp" })).rejects.toMatchObject({ code: "BROKEN" });
    expect(await documentText(Buffer.from("가짜"), { name: "a.bin", mimeType: "application/octet-stream" })).toBe("");
  });
});
