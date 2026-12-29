/**
 * 블록 목록 → 엑셀(.xlsx). SpreadsheetML을 직접 쓰고 zip.js로 묶는다(외부 라이브러리 없음).
 * - 답에 표가 있으면 표 하나가 시트 하나다. 시트 이름은 표 바로 앞 제목(없으면 "표 1"…).
 *   머리글 행은 굵게·틀 고정·자동 필터. 숫자처럼 보이는 칸(85, 3.5, 1,234, -2)은 숫자로 넣어 바로 계산할 수 있다.
 * - 표가 없으면 시트 하나에 블록을 한 줄씩 적는다(제목은 굵게, 목록은 들여 쓴 글머리표).
 */
import { buildZip } from "./zip.js";
import { runsText } from "./blocks.js";
import { xmlText } from "./docx.js";

const MAX_SHEET_NAME = 31;

/** 숫자로 넣을 칸. 앞자리 0(학번·전화번호)이나 너무 긴 수는 글자로 둔다. */
export const cellNumber = (text) => {
  const t = String(text || "").trim();
  if (!/^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(t)) return null;
  const digits = t.replace(/[-,.]/g, "");
  if (digits.length > 15) return null;
  if (/^-?0\d/.test(t)) return null;
  const value = Number(t.replace(/,/g, ""));
  return Number.isFinite(value) ? value : null;
};

const colName = (idx) => {
  let n = idx + 1;
  let name = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    name = String.fromCharCode(65 + r) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
};

// 한글·전각 글자는 두 칸 너비로 센다.
const displayWidth = (text) => [...String(text || "")].reduce((w, ch) => w + (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 2 : 1), 0);

const safeSheetName = (name, used, fallback) => {
  let base = String(name || "")
    .replace(/[\\/?*[\]:]/g, " ")
    .replace(/^'+|'+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SHEET_NAME);
  if (!base) base = fallback;
  let candidate = base;
  for (let n = 2; used.has(candidate.toLowerCase()); n += 1) {
    const suffix = ` (${n})`;
    candidate = base.slice(0, MAX_SHEET_NAME - suffix.length) + suffix;
  }
  used.add(candidate.toLowerCase());
  return candidate;
};

/** 시트 하나: rows는 [{ cells: string[], style?: "header" | "title" }] */
const sheetXml = ({ rows, header }) => {
  const widths = [];
  const rowXml = rows
    .map((row, r) => {
      const cells = row.cells
        .map((value, c) => {
          widths[c] = Math.max(widths[c] || 0, Math.min(60, Math.max(...String(value).split("\n").map(displayWidth))));
          if (value === "" || value === null || value === undefined) return "";
          const ref = `${colName(c)}${r + 1}`;
          const style = row.style === "header" ? 1 : row.style === "title" ? 2 : 3;
          const number = row.style ? null : cellNumber(value);
          if (number !== null) return `<c r="${ref}" s="4"><v>${number}</v></c>`;
          return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  const cols = widths.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(8, Math.min(62, w + 2))}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const lastCol = colName(Math.max(0, widths.length - 1));
  const views = header
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const filter = header && rows.length > 1 ? `<autoFilter ref="A1:${lastCol}${rows.length}"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${views}<sheetFormatPr defaultRowHeight="16.5"/>${cols}<sheetData>${rowXml}</sheetData>${filter}</worksheet>`;
};

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="11"/><name val="맑은 고딕"/><family val="3"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/><family val="3"/></font><font><b/><sz val="13"/><name val="맑은 고딕"/><family val="3"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F7"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** 표가 있는 답: 표마다 시트. 시트 이름은 바로 앞 제목, 앞 문단의 굵은 줄 순으로 고른다. */
const tableSheets = (blocks) => {
  const sheets = [];
  const used = new Set();
  let lastHeading = "";
  for (const block of blocks) {
    if (block.type === "heading") lastHeading = runsText(block.runs);
    else if (block.type === "paragraph" && block.runs.length && block.runs.every((r) => r.bold || r.break)) lastHeading = runsText(block.runs);
    else if (block.type === "table") {
      const fallback = `표 ${sheets.length + 1}`;
      sheets.push({
        name: safeSheetName(lastHeading, used, fallback),
        header: true,
        rows: [{ cells: block.header.map(runsText), style: "header" }, ...block.rows.map((row) => ({ cells: row.map(runsText) }))],
      });
      lastHeading = "";
    }
  }
  return sheets;
};

/** 표가 없는 답: 한 시트에 블록을 한 줄씩. */
const textSheet = (blocks, title) => {
  const rows = [];
  if (title) rows.push({ cells: [title], style: "title" });
  for (const block of blocks) {
    if (block.type === "heading") rows.push({ cells: [runsText(block.runs)], style: "title" });
    else if (block.type === "paragraph" || block.type === "quote") rows.push({ cells: [runsText(block.runs)] });
    else if (block.type === "code") rows.push({ cells: [block.text] });
    else if (block.type === "list") {
      block.items.forEach((item, idx) => {
        const mark = block.ordered ? `${(block.start || 1) + idx}.` : "•";
        rows.push({ cells: [`${"    ".repeat(item.level)}${mark} ${runsText(item.runs)}`] });
      });
    }
  }
  return [{ name: safeSheetName(title, new Set(), "답"), header: false, rows }];
};

/**
 * @param {object[]} blocks parseBlocks 결과
 * @param {{ title?: string }} [options]
 * @returns {Buffer}
 */
export const blocksToXlsx = (blocks, { title = "" } = {}) => {
  const tables = tableSheets(blocks);
  const sheets = tables.length ? tables : textSheet(blocks, title);
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets
    .map((s, i) => `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("")}</sheets>${sheets.some((s) => s.header && s.rows.length > 1) ? `<definedNames>${sheets
    .map((s, i) => (s.header && s.rows.length > 1 ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xmlText(s.name.replace(/'/g, "''"))}'!$A$1:$${colName(Math.max(0, s.rows[0].cells.length - 1))}$${s.rows.length}</definedName>` : ""))
    .join("")}</definedNames>` : ""}</workbook>`;
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join("")}</Types>`;
  return buildZip([
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: "xl/workbook.xml", data: workbook },
    { name: "xl/_rels/workbook.xml.rels", data: workbookRels },
    { name: "xl/styles.xml", data: STYLES },
    ...sheets.map((sheet, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(sheet) })),
  ]);
};
