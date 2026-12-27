/** 시트 문서 → xlsx 파일. 읽는 쪽(xlsxRead.ts)이 읽는 것을 모두 적는다. */
import { CELL_TYPE, cellValue, columnName, sheetsOf, styleOf, TBook, TBookCell, TBookSheet } from "./book";
import { conditionsXml, filterXml } from "./xlsxRules";
import { styleTable } from "./xlsxStyles";
import { xmlText } from "./xml";
import { packZip } from "./zip";

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const TYPES = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const POINTS_PER_PIXEL = 3 / 4;
/** 엑셀이 받는 한 칸의 글자 수 */
const MAX_CELL_TEXT = 32767;
const MAX_NAME = 31;

const inOrder = <T,>(record: Record<number, T> | undefined): [number, T][] =>
  Object.keys(record ?? {})
    .map(Number)
    .sort((a, b) => a - b)
    .map((key) => [key, (record as Record<number, T>)[key]]);

const cellXml = (ref: string, cell: TBookCell, style: number, formula: string): string => {
  const value = cellValue(cell);
  const open = `<c r="${ref}"${style ? ` s="${style}"` : ""}`;
  const f = formula ? `<f>${xmlText(formula.replace(/^=/, ""))}</f>` : "";
  if (value === null || value === "") return f ? `${open}>${f}</c>` : style ? `${open}/>` : "";
  if (cell.t === CELL_TYPE.boolean || typeof value === "boolean") return `${open} t="b">${f}<v>${value && value !== "0" ? 1 : 0}</v></c>`;
  if (typeof value === "number" || (cell.t === CELL_TYPE.number && Number.isFinite(Number(value)))) {
    return Number.isFinite(Number(value)) ? `${open}>${f}<v>${Number(value)}</v></c>` : `${open}>${f}</c>`;
  }
  const text = String(value).slice(0, MAX_CELL_TEXT);
  if (f) return `${open} t="${/^#[A-Z/0]+[!?]?$/.test(text) ? "e" : "str"}">${f}<v>${xmlText(text)}</v></c>`;
  return `${open} t="inlineStr"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`;
};

const sheetXml = (book: TBook, sheet: TBookSheet, styles: ReturnType<typeof styleTable>, active: boolean): string => {
  const rows = new Map(inOrder(sheet.cellData));
  const filtered = new Set(sheet.filter?.cachedFilteredOut);
  for (const r of [...Object.keys(sheet.rowData).map(Number), ...Array.from(filtered)]) if (!rows.has(r)) rows.set(r, {});
  // 같은 수식을 나눠 쓰는 칸은 엔진이 저장할 때 풀어 준다(bookEngine.ts). 여기서는 칸마다 수식이 있다.
  const data = Array.from(rows.keys())
    .sort((a, b) => a - b)
    .map((r) => {
      const { h, hd: own } = sheet.rowData[r] ?? {};
      const hd = own || filtered.has(r);
      const cells = inOrder(rows.get(r))
        .map(([c, cell]) => (cell ? cellXml(`${columnName(c)}${r + 1}`, cell, styles.id(styleOf(book, cell)), cell.f ?? "") : ""))
        .join("");
      if (!cells && !h && !hd) return "";
      return `<row r="${r + 1}"${h ? ` ht="${h * POINTS_PER_PIXEL}" customHeight="1"` : ""}${hd ? ' hidden="1"' : ""}>${cells}</row>`;
    })
    .join("");

  const columns = inOrder(sheet.columnData)
    .filter(([, column]) => column && (column.w || column.hd))
    .map(([c, { w, hd }]) => {
      const width = ((w || sheet.defaultColumnWidth) - 5) / 7;
      return `<col min="${c + 1}" max="${c + 1}" width="${Math.max(0, Number(width.toFixed(2)))}" customWidth="1"${hd ? ' hidden="1"' : ""}/>`;
    })
    .join("");
  const merges = (sheet.mergeData ?? []).map(
    (range) => `<mergeCell ref="${columnName(range.startColumn)}${range.startRow + 1}:${columnName(range.endColumn)}${range.endRow + 1}"/>`
  );
  const { xSplit = 0, ySplit = 0 } = sheet.freeze ?? {};
  const pane =
    xSplit > 0 || ySplit > 0
      ? `<pane${xSplit > 0 ? ` xSplit="${xSplit}"` : ""}${ySplit > 0 ? ` ySplit="${ySplit}"` : ""} topLeftCell="${columnName(Math.max(0, xSplit))}${Math.max(0, ySplit) + 1}"` +
        ` activePane="${xSplit > 0 && ySplit > 0 ? "bottomRight" : ySplit > 0 ? "bottomLeft" : "topRight"}" state="frozen"/>`
      : "";
  return (
    `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView${sheet.showGridlines === 0 ? ' showGridLines="0"' : ""}${active ? ' tabSelected="1"' : ""} workbookViewId="0">${pane}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultColWidth="${((sheet.defaultColumnWidth - 5) / 7).toFixed(2)}" defaultRowHeight="${sheet.defaultRowHeight * POINTS_PER_PIXEL}" customHeight="1"/>` +
    `${columns ? `<cols>${columns}</cols>` : ""}<sheetData>${data}</sheetData>${sheet.filter ? filterXml(sheet.filter) : ""}` +
    `${merges.length ? `<mergeCells count="${merges.length}">${merges.join("")}</mergeCells>` : ""}${conditionsXml(sheet.conditions ?? [], styles.extraId)}</worksheet>`
  );
};

/** 엑셀이 받는 시트 이름으로. 쓸 수 없는 글자를 빼고 31자로 줄이고 겹치지 않게 한다. */
const sheetNames = (sheets: TBookSheet[]): string[] => {
  const used = new Set<string>();
  return sheets.map((sheet, i) => {
    const base = sheet.name.replace(/[\\/?*[\]:]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, MAX_NAME) || `Sheet${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${base.slice(0, MAX_NAME - 5)} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
};

export const writeXlsx = async (book: TBook): Promise<Uint8Array> => {
  const sheets = sheetsOf(book);
  const names = sheetNames(sheets);
  const styles = styleTable();
  const active = Math.max(0, sheets.findIndex((sheet) => !sheet.hidden));
  const pages = sheets.map((sheet, i) => sheetXml(book, sheet, styles, i === active));
  const part = (i: number) => `worksheets/sheet${i + 1}.xml`;
  const link = (id: number, kind: string, target: string) => `<Relationship Id="rId${id}" Type="${OFFICE}/${kind}" Target="${target}"/>`;

  return packZip([
    {
      name: "[Content_Types].xml",
      text:
        `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPES}.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="${TYPES}.styles+xml"/>` +
        `${pages.map((_, i) => `<Override PartName="/xl/${part(i)}" ContentType="${TYPES}.worksheet+xml"/>`).join("")}</Types>`,
    },
    { name: "_rels/.rels", text: `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${link(1, "officeDocument", "xl/workbook.xml")}</Relationships>` },
    {
      name: "xl/workbook.xml",
      text:
        `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><bookViews><workbookView activeTab="${active}"/></bookViews><sheets>` +
        `${sheets.map((sheet, i) => `<sheet name="${xmlText(names[i])}" sheetId="${i + 1}"${sheet.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      text: `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${pages.map((_, i) => link(i + 1, "worksheet", part(i))).join("")}${link(pages.length + 1, "styles", "styles.xml")}</Relationships>`,
    },
    { name: "xl/styles.xml", text: HEAD + styles.xml() },
    ...pages.map((text, i) => ({ name: `xl/${part(i)}`, text })),
  ]);
};
