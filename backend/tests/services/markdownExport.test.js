import zlib from "node:zlib";
import { parseBlocks, titleFromBlocks } from "../../src/services/markdownExport/blocks.js";
import { exportMarkdown, fileBaseName } from "../../src/services/markdownExport/index.js";
import { cellNumber } from "../../src/services/markdownExport/xlsx.js";
import { crc32 } from "../../src/services/markdownExport/zip.js";
import { contentDisposition, exportAlterAnswer } from "../../src/routes/alterAnswerExportHandler.js";

/** 시험용 ZIP 읽개: 중앙 디렉터리를 따라 파일 이름 → 글을 돌려준다. */
const unzip = (buf) => {
  const files = {};
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i += 1) {
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    const crc = buf.readUInt32LE(at + 16);
    const name = buf.slice(at + 46, at + 46 + nameLen).toString("utf8");
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = zlib.inflateRawSync(buf.slice(dataAt, dataAt + size));
    expect(crc32(raw)).toBe(crc);
    files[name] = raw.toString("utf8");
    at += 46 + nameLen;
  }
  return files;
};

const ANSWER = `## 2학년 1반 평가 요약

이번 **중간고사** 결과예요. [Altsis](https://next.altsis.org)에서 볼 수 있어요.
둘째 줄.

### 학생별 점수

| 학번 | 이름 | 점수 |
|---|---|---:|
| 020101 | 김하늘 | 85 |
| 020102 | 이바다 | 1,234.5 |
| 020103 | 박구름 | a \\| b |

1. 보충 수업
2. 학부모 안내
   - 가정통신문
3. 재평가

\`\`\`html-app
<button>앱</button>
\`\`\``;

describe("markdownExport blocks", () => {
  test("headings, paragraphs with line breaks, tables, nested lists", () => {
    const blocks = parseBlocks(ANSWER);
    expect(blocks.map((b) => b.type)).toEqual(["heading", "paragraph", "heading", "table", "list"]);
    expect(blocks[1].runs).toEqual(
      expect.arrayContaining([
        { text: "중간고사", bold: true },
        { text: "Altsis", link: "https://next.altsis.org" },
        { text: "", break: true },
      ])
    );
    const table = blocks[3];
    expect(table.header.map((c) => c[0].text)).toEqual(["학번", "이름", "점수"]);
    expect(table.rows[2][2]).toEqual([{ text: "a | b" }]);
    expect(blocks[4]).toMatchObject({ ordered: true, start: 1 });
    expect(blocks[4].items.map((i) => i.level)).toEqual([0, 0, 1, 0]);
    expect(titleFromBlocks(blocks)).toBe("2학년 1반 평가 요약");
  });

  test("an app fence is not document text", () => {
    expect(parseBlocks("```html-app\n<b>x</b>\n```").length).toBe(0);
    expect(parseBlocks("```js\nconst a = 1;\n```")).toEqual([{ type: "code", text: "const a = 1;" }]);
  });

  test("an HTML document answer becomes the same blocks", () => {
    const blocks = parseBlocks(
      '<h1>가정통신문</h1><p style="color:red">학부모님께 <strong>안내</strong>드립니다.<br>둘째 줄</p><ul><li>하나</li><li>둘</li></ul><table><tr><th>날짜</th><th>내용</th></tr><tr><td>12/20</td><td>방학식 &amp; 종업식</td></tr></table><script>alert(1)</script>'
    );
    expect(blocks.map((b) => b.type)).toEqual(["heading", "paragraph", "list", "table"]);
    expect(blocks[3].rows[0][1]).toEqual([{ text: "방학식 & 종업식" }]);
    expect(JSON.stringify(blocks)).not.toContain("alert");
  });

  test("links that are not web or mail addresses are dropped", () => {
    expect(parseBlocks("[누르기](javascript:void)")[0].runs).toEqual([{ text: "누르기" }]);
  });
});

describe("markdownExport files", () => {
  test("docx: Word heading styles, numbered lists, a header-row table and a real hyperlink", () => {
    const file = exportMarkdown({ content: ANSWER, format: "docx" });
    expect(file.filename).toBe("2학년 1반 평가 요약.docx");
    const parts = unzip(file.buffer);
    expect(Object.keys(parts)).toEqual(
      expect.arrayContaining(["[Content_Types].xml", "word/document.xml", "word/styles.xml", "word/numbering.xml"])
    );
    const doc = parts["word/document.xml"];
    expect(doc).toContain('<w:pStyle w:val="Heading2"/>');
    expect(doc).toContain("<w:tblHeader/>");
    expect(doc).toContain('<w:ilvl w:val="1"/>');
    expect(doc).toMatch(/<w:hyperlink r:id="rLink1">/);
    expect(parts["word/_rels/document.xml.rels"]).toContain('Target="https://next.altsis.org" TargetMode="External"');
    expect(doc).not.toContain("<button>");
  });

  test("xlsx: one sheet per table named after its heading, numbers stay numbers", () => {
    const parts = unzip(exportMarkdown({ content: ANSWER, format: "xlsx" }).buffer);
    expect(parts["xl/workbook.xml"]).toContain('<sheet name="학생별 점수"');
    const sheet = parts["xl/worksheets/sheet1.xml"];
    expect(sheet).toContain('<c r="C2" s="4"><v>85</v></c>');
    expect(sheet).toContain("<v>1234.5</v>");
    // 앞자리 0인 학번은 글자로 남는다.
    expect(sheet).toContain('<c r="A2" t="inlineStr" s="3"><is><t xml:space="preserve">020101</t>');
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<autoFilter ref="A1:C4"/>');
  });

  test("xlsx without tables writes the answer one line per row", () => {
    const parts = unzip(exportMarkdown({ content: "짧은 답이에요.\n\n- 하나\n- 둘", format: "xlsx" }).buffer);
    const sheet = parts["xl/worksheets/sheet1.xml"];
    expect(sheet).toContain("짧은 답이에요.");
    expect(sheet).toContain("• 둘");
  });

  test("control characters and markup are escaped", () => {
    const doc = unzip(exportMarkdown({ content: "a < b & c\u0001 \"q\"", format: "docx" }).buffer)["word/document.xml"];
    expect(doc).toContain("a &lt; b &amp; c &quot;q&quot;");
  });

  test("numbers and file names", () => {
    expect(cellNumber("1,234")).toBe(1234);
    expect(cellNumber("-3.5")).toBe(-3.5);
    expect(cellNumber("010")).toBeNull();
    expect(cellNumber("12/20")).toBeNull();
    expect(fileBaseName('a/b:"c".', "x")).toBe("a b c");
    expect(fileBaseName("  ", "기본")).toBe("기본");
  });
});

describe("answer export handler", () => {
  const call = (body) => {
    const res = {
      headers: {},
      statusCode: 0,
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      send(payload) {
        this.payload = payload;
        return this;
      },
    };
    exportAlterAnswer({ body }, res);
    return res;
  };

  test("returns the file with a UTF-8 file name", () => {
    const res = call({ content: "# 안내\n\n본문", format: "docx" });
    expect(res.statusCode).toBe(200);
    expect(Buffer.isBuffer(res.payload)).toBe(true);
    expect(res.headers["Content-Disposition"]).toBe(contentDisposition("안내.docx"));
    expect(res.headers["Content-Disposition"]).toContain("filename*=UTF-8''%EC%95%88%EB%82%B4.docx");
  });

  test("rejects unknown formats and empty answers", () => {
    expect(call({ content: "x", format: "exe" }).statusCode).toBe(400);
    expect(call({ content: "  ", format: "docx" }).statusCode).toBe(400);
    expect(call({ content: "x".repeat(200_001), format: "xlsx" }).statusCode).toBe(400);
  });
});
