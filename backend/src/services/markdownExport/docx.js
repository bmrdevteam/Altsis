/**
 * 블록 목록 → Word 문서(.docx). WordprocessingML을 직접 쓰고 zip.js로 묶는다(외부 라이브러리 없음).
 * 제목은 Word 제목 스타일(탐색 창·목차에 잡힘), 목록은 Word 번호 매기기, 표는 테두리·머리글 행이 있는 표다.
 * 한글 글꼴은 맑은 고딕을 쓴다(없는 컴퓨터는 Word가 비슷한 글꼴로 바꾼다).
 */
import { buildZip } from "./zip.js";
import { runsText } from "./blocks.js";

// XML 1.0에 넣을 수 없는 제어 문자는 뺀다(모델 답에 가끔 섞인다).
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
export const xmlText = (text) =>
  String(text ?? "")
    .replace(INVALID_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const FONT = "맑은 고딕";
const MONO = "Consolas";

// 링크는 문서 안 관계(rId)로 진짜 하이퍼링크를 만든다. 내보내기 한 번마다 새 목록을 쓴다.
let linkRels = [];

const runXml = (run, base = {}) => {
  if (run.break) return "<w:r><w:br/></w:r>";
  const style = { ...base, ...run };
  const props = [];
  if (style.code) props.push(`<w:rFonts w:ascii="${MONO}" w:hAnsi="${MONO}" w:eastAsia="${FONT}"/>`, '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>');
  if (style.bold) props.push("<w:b/>");
  if (style.italic) props.push("<w:i/>");
  if (style.link) props.push('<w:color w:val="1F5FBF"/>', '<w:u w:val="single"/>');
  const rPr = props.length ? `<w:rPr>${props.join("")}</w:rPr>` : "";
  const r = `<w:r>${rPr}<w:t xml:space="preserve">${xmlText(run.text)}</w:t></w:r>`;
  if (!style.link) return r;
  let idx = linkRels.indexOf(style.link);
  if (idx < 0) idx = linkRels.push(style.link) - 1;
  return `<w:hyperlink r:id="rLink${idx + 1}">${r}</w:hyperlink>`;
};

const runsXml = (runs, base) => (runs || []).map((run) => runXml(run, base)).join("");

const para = (inner, pPr = "") => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${inner}</w:p>`;

const tableXml = (block) => {
  const cols = Math.max(1, block.header.length);
  const width = Math.floor(9000 / cols);
  const cell = (runs, header) =>
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF2F7"/>' : ""}</w:tcPr>${para(runsXml(runs, header ? { bold: true } : {}), '<w:spacing w:before="40" w:after="40"/>')}</w:tc>`;
  const row = (cells, header) => `<w:tr>${header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells.map((c) => cell(c, header)).join("")}</w:tr>`;
  const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders>` +
    `<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${Array.from({ length: cols }, () => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>` +
    row(block.header, true) +
    block.rows.map((r) => row(r, false)).join("") +
    "</w:tbl>" +
    para("")
  );
};

/** 번호 목록마다 번호가 1부터 다시 시작하도록 목록 하나에 번호 정의(num) 하나를 준다. */
const numberingXml = (lists) => {
  const levels = (ordered) =>
    Array.from({ length: 5 }, (_, lvl) => {
      const fmt = ordered ? ["decimal", "lowerLetter", "lowerRoman", "decimal", "lowerLetter"][lvl] : "bullet";
      const text = ordered ? `%${lvl + 1}.` : ["•", "◦", "▪", "•", "◦"][lvl];
      return `<w:lvl w:ilvl="${lvl}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${(lvl + 1) * 400}" w:hanging="300"/></w:pPr></w:lvl>`;
    }).join("");
  const abstract = `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${levels(false)}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${levels(true)}</w:abstractNum>`;
  const nums = lists
    .map((list, idx) => {
      const override = list.ordered ? `<w:lvlOverride w:ilvl="0"><w:startOverride w:val="${list.start || 1}"/></w:lvlOverride>` : "";
      return `<w:num w:numId="${idx + 1}"><w:abstractNumId w:val="${list.ordered ? 1 : 0}"/>${override}</w:num>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${abstract}${nums}</w:numbering>`;
};

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
${[1, 2, 3, 4, 5, 6]
  .map((lvl) => {
    const size = [32, 28, 24, 22, 21, 21][lvl - 1];
    return `<w:style w:type="paragraph" w:styleId="Heading${lvl}"><w:name w:val="heading ${lvl}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${lvl < 3 ? 280 : 200}" w:after="100"/><w:outlineLvl w:val="${lvl - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  })
  .join("\n")}
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/><w:contextualSpacing/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="400"/><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="BFBFBF"/></w:pBdr></w:pPr><w:rPr><w:color w:val="595959"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="${MONO}" w:hAnsi="${MONO}" w:eastAsia="${FONT}"/><w:sz w:val="19"/></w:rPr></w:style>
</w:styles>`;

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;

const coreXml = (title) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlText(title)}</dc:title><dc:creator>Alter</dc:creator></cp:coreProperties>`;

const documentRels = (links) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
  links
    .map((url, idx) => `<Relationship Id="rLink${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xmlText(url)}" TargetMode="External"/>`)
    .join("") +
  "</Relationships>";

/**
 * @param {object[]} blocks parseBlocks 결과
 * @param {{ title?: string }} [options] title이 있고 답 첫 블록이 그 제목이 아니면 문서 맨 위에 제목 줄을 둔다.
 * @returns {Buffer}
 */
export const blocksToDocx = (blocks, { title = "" } = {}) => {
  linkRels = [];
  const lists = blocks.filter((b) => b.type === "list");
  const body = [];
  const firstText = blocks[0] && blocks[0].runs ? runsText(blocks[0].runs).trim() : "";
  if (title && firstText !== title) body.push(para(runXml({ text: title }), '<w:pStyle w:val="Title"/>'));
  for (const block of blocks) {
    if (block.type === "heading") body.push(para(runsXml(block.runs), `<w:pStyle w:val="Heading${block.level}"/>`));
    else if (block.type === "paragraph") body.push(para(runsXml(block.runs)));
    else if (block.type === "quote") body.push(para(runsXml(block.runs), '<w:pStyle w:val="Quote"/>'));
    else if (block.type === "rule") body.push(para("", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BFBFBF"/></w:pBdr>'));
    else if (block.type === "code") {
      for (const line of block.text.split("\n")) body.push(para(runXml({ text: line }), '<w:pStyle w:val="Code"/>'));
      body.push(para(""));
    } else if (block.type === "list") {
      const numId = lists.indexOf(block) + 1;
      for (const item of block.items) {
        body.push(para(runsXml(item.runs), `<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${item.level}"/><w:numId w:val="${numId}"/></w:numPr>`));
      }
    } else if (block.type === "table") body.push(tableXml(block));
  }
  if (!body.length) body.push(para(""));
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1300" w:bottom="1440" w:left="1300" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return buildZip([
    { name: "[Content_Types].xml", data: CONTENT_TYPES },
    { name: "_rels/.rels", data: ROOT_RELS },
    { name: "docProps/core.xml", data: coreXml(title) },
    { name: "word/document.xml", data: document },
    { name: "word/styles.xml", data: STYLES },
    { name: "word/numbering.xml", data: numberingXml(lists) },
    { name: "word/_rels/document.xml.rels", data: documentRels(linkRels) },
  ]);
};
