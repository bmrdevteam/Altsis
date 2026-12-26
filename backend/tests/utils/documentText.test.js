import { buildZip } from "../../src/services/markdownExport/zip.js";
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

  const docx = (body) => buildZip([{ name: "word/document.xml", data: `<w:document><w:body>${body}</w:body></w:document>` }]);

  test("워드를 일꾼 스레드에서 읽는다: 읽는 동안 다른 일이 멈추지 않는다", async () => {
    let ticks = 0;
    const clock = setInterval(() => (ticks += 1), 1);
    const row = "<w:tr><w:tc><w:p><w:t>가</w:t></w:p></w:tc><w:tc><w:p><w:t>1</w:t></w:p></w:tc></w:tr>";
    const texts = await Promise.all([1, 2, 3].map(() => documentText(docx(`<w:tbl>${row.repeat(2)}</w:tbl>`), { name: "a.docx" })));
    clearInterval(clock);
    expect(texts).toEqual(Array(3).fill("가\t1\n가\t1"));
    expect(ticks).toBeGreaterThan(5);
  });

  test("시간을 넘기면 끊고, 다음 파일은 그대로 읽는다", async () => {
    const file = docx("<w:p><w:t>안녕</w:t></w:p>");
    await expect(documentText(file, { name: "a.docx", deadlineMs: 1 })).rejects.toMatchObject({ code: "TOO_BIG" });
    expect(await documentText(file, { name: "a.docx" })).toBe("안녕");
  });
});
