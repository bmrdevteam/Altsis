/** 엑셀·한글·워드 파일에서 글 꺼내기(utils/officeText.js). 표본은 형식 규격대로 여기서 만든다. */
import zlib from "node:zlib";
import { buildZip } from "../../src/services/markdownExport/zip.js";
import { docxText, hwpText, hwpxText, plainText, pptxText, xlsxText } from "../../src/utils/officeText.js";

const zip = (files) => buildZip(Object.entries(files).map(([name, data]) => ({ name, data })));

const workbook = (sheets, extra = {}) =>
  zip({
    "xl/workbook.xml": `<workbook><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="t" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    "xl/sharedStrings.xml": `<sst><si><t>이름</t></si><si><r><t>가</t></r><r><t>온</t></r><rPh sb="0" eb="1"><t>읽기</t></rPh></si><si/><si><t>쉼표, &amp; 따옴"표</t></si></sst>`,
    "xl/styles.xml": `<styleSheet><numFmts><numFmt numFmtId="170" formatCode="yyyy&quot;년&quot; m"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/></cellXfs></styleSheet>`,
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet><sheetData>${s.rows}</sheetData></worksheet>`])),
    ...extra,
  });

describe("엑셀", () => {
  const rows =
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>점수</t></is></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="1"><v>46391</v></c><c r="C2"><f>1+1</f><v>0.30000000000000004</v></c><c r="D2" t="s"><v>3</v></c></row>' +
    '<row r="3"><c r="A3" s="2"/></row><row r="4"><c r="B4" s="2"><v>46391.5</v></c><c r="C4" t="b"><v>1</v></c></row>';
  test("칸 자리·날짜·꾸민 글·쉼표를 지킨 CSV", () => {
    expect(xlsxText(workbook([{ name: "1반", rows }]))).toBe('이름,,점수\n가온,2027-01-04,0.3,"쉼표, & 따옴""표"\n,2027-01-04 12:00,TRUE');
  });
  test("시트가 여럿이면 이름을 적고 숨긴 시트는 뺀다", () => {
    const one = '<row><c t="inlineStr"><is><t>값</t></is></c></row>';
    expect(xlsxText(workbook([{ name: "1반", rows: one }, { name: "2반", rows: one }, { name: "비밀", rows: one, hidden: true }]))).toBe("[1반]\n값\n\n[2반]\n값");
  });
  test("엑셀이 아니면 오류", () => {
    expect(() => xlsxText(zip({ "a.txt": "x" }))).toThrow("BROKEN");
  });
  test("풀면 지나치게 큰 파일은 막는다", () => {
    const bomb = " ".repeat(41 * 1024 * 1024);
    expect(() => xlsxText(workbook([{ name: "a", rows: "" }], { "xl/worksheets/sheet1.xml": bomb }))).toThrow("TOO_BIG");
  });
});

test("워드: 문단은 줄, 표는 탭으로 나눈 줄", () => {
  const cell = (t) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  const xml = `<w:document><w:body><w:p><w:r><w:t xml:space="preserve">안내 </w:t></w:r><w:r><w:t>글</w:t><w:br/><w:t>둘째</w:t></w:r></w:p><w:tbl><w:tr>${cell("이름")}${cell("점수")}</w:tr><w:tr>${cell("가온")}${cell("9")}</w:tr></w:tbl><w:p><w:r><w:t>끝</w:t></w:r></w:p></w:body></w:document>`;
  expect(docxText(zip({ "word/document.xml": xml }))).toBe("안내 글\n둘째\n이름\t점수\n가온\t9\n끝");
});

test("한글 hwpx: 구역 차례대로, 문단 안의 표도 줄로", () => {
  const cell = (t) => `<hp:tc><hp:subList><hp:p><hp:run><hp:t>${t}</hp:t></hp:run></hp:p></hp:subList></hp:tc>`;
  const first = `<hs:sec><hp:p><hp:run><hp:t>상담 &lt;안내&gt;</hp:t></hp:run></hp:p><hp:p><hp:run><hp:tbl><hp:tr>${cell("이름")}${cell("시간")}</hp:tr><hp:tr>${cell("가온")}${cell("15:00")}</hp:tr></hp:tbl></hp:run></hp:p></hs:sec>`;
  const later = "<hs:sec><hp:p><hp:run><hp:t>둘째 구역</hp:t></hp:run></hp:p></hs:sec>";
  expect(hwpxText(zip({ "Contents/section10.xml": later, "Contents/section0.xml": first }))).toBe("상담 <안내>\n이름\t시간\n가온\t15:00\n\n둘째 구역");
});

test("파워포인트: 장마다 번호", () => {
  expect(pptxText(zip({ "ppt/slides/slide1.xml": "<p:sld><a:p><a:r><a:t>제목</a:t></a:r></a:p><a:p><a:r><a:t>내용</a:t></a:r></a:p></p:sld>" }))).toBe("[1]\n제목\n내용");
});

/** 흐름 몇 개를 담은 복합 문서(CFB). 작은 흐름은 작은 섹터(64바이트)에 둔다. */
const cfb = (streams) => {
  const FREE = 0xffffffff;
  const END = 0xfffffffe;
  const padded = (buf, size) => Buffer.concat([buf, Buffer.alloc((size - (buf.length % size)) % size)]);
  const u32 = (numbers, size) => {
    const buf = Buffer.alloc(size, 0xff);
    numbers.forEach((n, i) => buf.writeUInt32LE(n, i * 4));
    return buf;
  };
  const entry = (name, type, start, size) => {
    const buf = Buffer.alloc(128);
    buf.write(name, 0, "utf16le");
    buf.writeUInt16LE((name.length + 1) * 2, 64);
    buf[66] = type;
    buf.writeUInt32LE(start, 116);
    buf.writeUInt32LE(size, 120);
    return buf;
  };
  const sectors = []; // 0: FAT, 1~: 나머지
  const fat = [0xfffffffd];
  const put = (buf) => {
    const start = sectors.length + 1;
    const whole = padded(buf, 512);
    const count = whole.length / 512;
    for (let i = 0; i < count; i += 1) {
      sectors.push(whole.subarray(i * 512, (i + 1) * 512));
      fat.push(i === count - 1 ? END : start + i + 1);
    }
    return start;
  };
  const mini = [];
  const miniFat = [];
  const entries = streams.map(([name, data]) => {
    if (data.length >= 4096) return entry(name, 2, put(data), data.length);
    const start = miniFat.length;
    const whole = padded(data, 64);
    mini.push(whole);
    for (let i = 0; i < whole.length / 64; i += 1) miniFat.push(i === whole.length / 64 - 1 ? END : start + i + 1);
    return entry(name, 2, start, data.length);
  });
  const miniStream = Buffer.concat(mini);
  const miniStart = put(miniStream);
  const miniFatStart = put(u32(miniFat, 512));
  const directory = put(Buffer.concat([entry("Root Entry", 5, miniStart, miniStream.length), ...entries]));
  const header = Buffer.alloc(512, 0);
  Buffer.from("d0cf11e0a1b11ae1", "hex").copy(header);
  header.writeUInt16LE(9, 30);
  header.writeUInt16LE(6, 32);
  header.writeUInt32LE(directory, 48);
  header.writeUInt32LE(4096, 56);
  header.writeUInt32LE(miniFatStart, 60);
  header.writeUInt32LE(END, 68);
  header.fill(0xff, 76);
  header.writeUInt32LE(0, 76);
  expect(fat.length).toBeLessThanOrEqual(128);
  return Buffer.concat([header, u32([...fat, FREE].slice(0, 128), 512), ...sectors]);
};
const record = (tag, level, body) => {
  const head = Buffer.alloc(4);
  head.writeUInt32LE(tag + level * 1024 + Math.min(body.length, 0xfff) * 2 ** 20);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  return Buffer.concat(body.length >= 0xfff ? [head, size, body] : [head, body]);
};
const text = (value) => Buffer.from(`${value}\r`, "utf16le");
const cellHead = (row, col) => {
  const body = Buffer.alloc(34);
  body.writeUInt16LE(col, 8);
  body.writeUInt16LE(row, 10);
  return record(72, 2, body);
};
const hwp = (records, { flags = 1 } = {}) => {
  const header = Buffer.alloc(256);
  header.write("HWP Document File", 0, "latin1");
  header.writeUInt32LE(flags, 36);
  return cfb([["FileHeader", header], ["Section0", zlib.deflateRawSync(Buffer.concat(records))]]);
};

describe("한글 5.0(hwp)", () => {
  // 표가 놓인 자리는 여덟 칸짜리 조종 글자(11)다.
  const anchor = Buffer.concat([Buffer.from([11, 0]), Buffer.from("tbl  ", "latin1"), Buffer.alloc(7), Buffer.from([11, 0]), Buffer.from("\r", "utf16le")]);
  test("문단과 표를 읽는다", () => {
    expect(anchor.length).toBe(18);
    const table = [
      record(67, 1, anchor),
      record(71, 1, Buffer.from(" lbt")),
      record(77, 2, Buffer.alloc(22)),
      ...[["이름", 0, 0], ["시간", 0, 1], ["가온", 1, 0], ["15:00", 1, 1]].flatMap(([value, row, col]) => [cellHead(row, col), record(66, 2, Buffer.alloc(22)), record(67, 3, text(value))]),
    ];
    const out = hwpText(hwp([record(66, 0, Buffer.alloc(22)), record(67, 1, text("상담 안내")), ...table, record(66, 0, Buffer.alloc(22)), record(67, 1, text("긴 글 ".repeat(900)))]));
    expect(out.startsWith("상담 안내\n\n이름\t시간\n가온\t15:00\n긴 글 긴 글")).toBe(true);
    expect(out.length).toBeGreaterThan(3500);
  });
  test("암호가 걸렸거나 한글 파일이 아니면 오류", () => {
    expect(() => hwpText(hwp([], { flags: 3 }))).toThrow("LOCKED");
    expect(() => hwpText(Buffer.from("그냥 글"))).toThrow("BROKEN");
  });
});

test("CP949로 저장한 CSV도 한글로 읽는다", () => {
  expect(plainText(Buffer.from([0xb0, 0xa1, 0xbf, 0xc2, 0x2c, 0x39]))).toBe("가온,9");
  expect(plainText(Buffer.from("﻿가온", "utf8"))).toBe("가온");
});

test("긴 빈칸이 든 문서도 길이만큼만 걸린다", () => {
  const body = `<w:p><w:t>앞${" ".repeat(400000)}뒤</w:t></w:p>`;
  const started = Date.now();
  expect(docxText(zip({ "word/document.xml": `<w:document>${body}</w:document>` }))).toHaveLength(400002);
  expect(Date.now() - started).toBeLessThan(3000);
});
