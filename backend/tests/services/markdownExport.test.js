import zlib from "node:zlib";
import { parseBlocks, titleFromBlocks } from "../../src/services/markdownExport/blocks.js";
import { exportMarkdown, fileBaseName } from "../../src/services/markdownExport/index.js";
import { cellNumber } from "../../src/services/markdownExport/xlsx.js";
import { crc32 } from "../../src/services/markdownExport/zip.js";
import { contentDisposition, exportAlterAnswer } from "../../src/routes/alterAnswerExportHandler.js";
import { exportDocument } from "../../src/routes/documentExportHandler.js";
import { blocksToDocx } from "../../src/services/markdownExport/docx.js";
import { DOCUMENT_LIMITS, sanitizeDocumentBlocks } from "../../src/services/markdownExport/documentBlocks.js";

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

describe("editor document blocks", () => {
  const text = (value) => [{ text: value }];
  const documentXml = (blocks, options) => unzip(blocksToDocx(sanitizeDocumentBlocks(blocks), options))["word/document.xml"];

  test("anything that is not a list of blocks is refused", () => {
    expect(sanitizeDocumentBlocks("# 글")).toBeNull();
    expect(sanitizeDocumentBlocks({ type: "paragraph" })).toBeNull();
    expect(sanitizeDocumentBlocks([])).toEqual([]);
  });

  test("unknown block types and fields are dropped", () => {
    const blocks = sanitizeDocumentBlocks([
      { type: "script", text: "x" },
      null,
      { type: "paragraph", runs: [{ text: "글", bold: true, onclick: "x", color: "red", highlight: "#fff3bf" }], align: "middle" },
    ]);
    expect(blocks).toEqual([{ type: "paragraph", runs: [{ text: "글", bold: true, highlight: "FFF3BF" }] }]);
  });

  test("only web and mail links survive", () => {
    const [block] = sanitizeDocumentBlocks([
      { type: "paragraph", runs: [{ text: "가", link: "javascript:alert(1)" }, { text: "나", link: "https://next.altsis.org" }] },
    ]);
    expect(block.runs).toEqual([{ text: "가" }, { text: "나", link: "https://next.altsis.org" }]);
  });

  test("text past the document limit is cut", () => {
    const long = "가".repeat(DOCUMENT_LIMITS.chars);
    const blocks = sanitizeDocumentBlocks([
      { type: "paragraph", runs: text(long) },
      { type: "paragraph", runs: text("넘친 글") },
    ]);
    expect(blocks[0].runs[0].text).toHaveLength(DOCUMENT_LIMITS.chars);
    expect(blocks[1].runs).toEqual([]);
  });

  test("alignment, colour, highlight, strike and underline reach the Word file", () => {
    const xml = documentXml([
      { type: "heading", level: 2, runs: text("오른쪽 제목"), align: "right" },
      {
        type: "paragraph",
        align: "center",
        runs: [
          { text: "빨강", color: "#e03131" },
          { text: "형광", highlight: "#fff3bf" },
          { text: "취소", strike: true },
          { text: "밑줄", underline: true },
        ],
      },
      { type: "paragraph", runs: text("양쪽"), align: "justify" },
    ]);
    expect(xml).toContain('<w:pStyle w:val="Heading2"/><w:jc w:val="right"/>');
    expect(xml).toContain('<w:jc w:val="center"/>');
    expect(xml).toContain('<w:jc w:val="both"/>');
    expect(xml).toContain('<w:color w:val="E03131"/>');
    expect(xml).toContain('w:fill="FFF3BF"');
    expect(xml).toContain("<w:strike/>");
    expect(xml).toContain('<w:rPr><w:u w:val="single"/></w:rPr>');
  });

  test("an empty paragraph stays as a blank line", () => {
    const xml = documentXml([
      { type: "paragraph", runs: text("위") },
      { type: "paragraph", runs: [] },
      { type: "paragraph", runs: text("아래") },
    ]);
    expect(xml.match(/<w:p>/g)).toHaveLength(3);
  });

  test("task list items carry a box in place of a bullet", () => {
    const xml = documentXml([
      {
        type: "list",
        ordered: false,
        items: [
          { level: 0, runs: text("할 일"), checked: false },
          { level: 1, runs: text("한 일"), checked: true },
        ],
      },
    ]);
    expect(xml).toContain("☐ </w:t>");
    expect(xml).toContain("☑ </w:t>");
    // 네모가 글머리 구실을 하므로 글머리표는 붙이지 않고 단계만큼 들여 쓴다.
    expect(xml).not.toContain("<w:numPr>");
    expect(xml).toContain('<w:ind w:left="800" w:hanging="300"/>');
  });

  test("nested list items keep their level", () => {
    const xml = documentXml([{ type: "list", ordered: true, items: [{ level: 0, runs: text("가") }, { level: 2, runs: text("나") }] }]);
    expect(xml).toContain('<w:ilvl w:val="2"/>');
  });

  test("merged cells: gridSpan across, vMerge down with a continuation cell on every row below", () => {
    const cell = (value, extra = {}) => ({ paragraphs: [{ runs: text(value) }], ...extra });
    const xml = documentXml([
      {
        type: "grid",
        cols: 3,
        rows: [
          [cell("합친 머리", { colspan: 2, header: true }), cell("끝", { header: true })],
          [cell("세로", { rowspan: 2, fill: "#fff3bf" }), cell("가"), cell("나")],
          [cell("다"), cell("라")],
        ],
      },
    ]);
    const rows = xml.split("<w:tr>").slice(1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('<w:gridSpan w:val="2"/>');
    expect(rows[0].match(/<w:tc>/g)).toHaveLength(2);
    expect(rows[1]).toContain('<w:vMerge w:val="restart"/>');
    expect(rows[1].match(/<w:tc>/g)).toHaveLength(3);
    // 셋째 줄: 이어짐 칸 + 두 칸. 글 순서는 다, 라.
    expect(rows[2].match(/<w:tc>/g)).toHaveLength(3);
    expect(rows[2].indexOf("<w:vMerge/>")).toBeLessThan(rows[2].indexOf("다"));
    expect(rows[2]).toContain('w:fill="FFF3BF"');
    // 열 너비의 합은 줄마다 같다.
    const widths = rows.map((row) => [...row.matchAll(/<w:tcW w:w="(\d+)"/g)].reduce((sum, m) => sum + Number(m[1]), 0));
    expect(new Set(widths).size).toBe(1);
  });

  test("a cell keeps its paragraphs apart and their alignment", () => {
    const xml = documentXml([
      { type: "grid", cols: 1, rows: [[{ paragraphs: [{ runs: text("첫 줄") }, { runs: text("둘째 줄"), align: "right" }] }]] },
    ]);
    const cell = xml.split("<w:tc>")[1].split("</w:tc>")[0];
    expect(cell.match(/<w:p>/g)).toHaveLength(2);
    expect(cell).toContain('<w:jc w:val="right"/>');
  });

  test("a row with too few or too many cells still fills the grid", () => {
    const cell = (value) => ({ paragraphs: [{ runs: text(value) }] });
    const xml = documentXml([{ type: "grid", cols: 2, rows: [[cell("하나")], [cell("가"), cell("나"), cell("넘침")]] }]);
    const rows = xml.split("<w:tr>").slice(1);
    expect(rows[0].match(/<w:tc>/g)).toHaveLength(2);
    expect(rows[1].match(/<w:tc>/g)).toHaveLength(2);
    expect(xml).not.toContain("넘침");
  });

  test("an image is named, not silently dropped", () => {
    expect(documentXml([{ type: "image", alt: "운동장 사진" }])).toContain("[그림: 운동장 사진]");
  });

  test("markup in text is escaped", () => {
    const xml = documentXml([{ type: "paragraph", runs: text('<w:p> & "따옴표"') }]);
    expect(xml).toContain("&lt;w:p&gt; &amp; &quot;따옴표&quot;");
  });
});

describe("document export handler", () => {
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
    exportDocument({ body }, res);
    return res;
  };
  const blocks = [{ type: "paragraph", runs: [{ text: "본문" }] }];

  test("names the file after the title and puts the title on top", () => {
    const res = call({ blocks, title: "가정 통신문" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["Content-Disposition"]).toBe(contentDisposition("가정 통신문.docx"));
    const xml = unzip(res.payload)["word/document.xml"];
    expect(xml.indexOf("가정 통신문")).toBeLessThan(xml.indexOf("본문"));
  });

  test("page setup, page break, footnotes, scripts and table of contents reach the Word file", () => {
    const files = unzip(
      call({
        blocks: [
          { type: "toc", entries: [{ level: 1, text: "목적 & 뜻" }, { level: 9, text: "세부" }] },
          { type: "paragraph", runs: [{ text: "H" }, { text: "2", script: "sub" }, { text: "", footnote: "출처 <3쪽>" }, { text: "", footnote: "둘째" }] },
          { type: "pageBreak" },
          { type: "paragraph", runs: [{ text: "끝" }] },
        ],
        page: { landscape: true, margin: "narrow", header: "별무리 & 학교", footer: "담당", number: "auto" },
      }).payload,
    );
    const xml = files["word/document.xml"];
    expect(xml).toContain('<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>');
    expect(xml).toContain('<w:vertAlign w:val="subscript"/>');
    expect(xml).toContain('<w:br w:type="page"/>');
    expect(xml.match(/w:footnoteReference w:id="\d"/g)).toEqual(['w:footnoteReference w:id="1"', 'w:footnoteReference w:id="2"']);
    expect(xml).toContain('TOC \\o "1-3"');
    expect(xml).toContain("목적 &amp; 뜻");
    expect(files["word/footnotes.xml"]).toContain("출처 &lt;3쪽&gt;");
    // 가리키는 머리글·바닥글 파일이 모두 있고 종류도 적혀 있다
    const targets = [...files["word/_rels/document.xml.rels"].matchAll(/Id="rPage\d+"[^>]*Target="([^"]+)"/g)].map(([, target]) => target);
    expect(targets).toHaveLength(4);
    for (const target of targets) {
      expect(files[`word/${target}`]).toBeTruthy();
      expect(files["[Content_Types].xml"]).toContain(`/word/${target}`);
    }
    expect(files["word/header1.xml"]).toContain("별무리 &amp; 학교");
    // 기본은 첫 쪽에 번호가 없다
    const numbered = targets.filter((target) => files[`word/${target}`].includes("NUMPAGES"));
    expect(numbered).toEqual(["footer2.xml"]);
    expect(xml).toContain("<w:titlePg/>");
  });

  test("an odd page setup falls back to the usual page, and a second export starts its footnotes over", () => {
    const blocks = [{ type: "paragraph", runs: [{ text: "글" }, { text: "", footnote: "하나" }] }];
    const page = { landscape: "yes", margin: "constructor", number: "없는 값", header: 3 };
    call({ blocks, page });
    const files = unzip(call({ blocks, page }).payload);
    expect(files["word/document.xml"]).toContain('<w:pgSz w:w="11906" w:h="16838"/>');
    expect(files["word/document.xml"]).toContain('w:footnoteReference w:id="1"');
    expect(files["word/header1.xml"]).toBeUndefined();
  });

  test("without a title the first line names the file", () => {
    expect(call({ blocks }).headers["Content-Disposition"]).toBe(contentDisposition("본문.docx"));
  });

  test("refuses input that is not a block list, and empty documents", () => {
    expect(call({ blocks: "# 글" }).statusCode).toBe(400);
    expect(call({ blocks: [{ type: "unknown" }] }).statusCode).toBe(400);
    expect(call({}).statusCode).toBe(400);
  });
});
