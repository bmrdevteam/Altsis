/**
 * xlsx 파일 → 시트 문서. 값·수식·서식·합친 칸·너비·높이·틀 고정·숨김을 읽는다.
 * 링크·메모·그림·차트·입력 제한·인쇄 모양은 갈래마다 파일이 따로 있다(xlsxLinks·xlsxNotes·xlsxPictures·xlsxCharts·xlsxValidations·xlsxPrint).
 * 피벗·매크로는 읽지 않는다. 읽는 것을 늘리면 사라지는 것 찾기(xlsxLost.ts)도 고친다.
 */
import {
  CELL_TYPE,
  COLUMN_WIDTH,
  columnIndex,
  newSheet,
  printsLines,
  ROW_HEIGHT,
  TBook,
  TBookCell,
  TBookChart,
  TBookNote,
  TBookPicture,
  TBookSheet,
  TBookStyle,
} from "./book";
import { shiftFormula, standsAlone } from "./formula";
import { child, childrenOf, parseXml, TXmlNode } from "./xml";
import { readLinks, relationsOf } from "./xlsxLinks";
import { readNotes, readThreads } from "./xlsxNotes";
import { readChart } from "./xlsxCharts";
import { pictureOf, placeOf, readDrawing, readFrames } from "./xlsxPictures";
import { readPrint, readPrintTitles } from "./xlsxPrint";
import { readConditions, readFilter, TRuleContext } from "./xlsxRules";
import { readExtraStyles, readStyles, readTheme } from "./xlsxStyles";
import { readValidations } from "./xlsxValidations";
import { openZip, TZipReader } from "./zip";

/** 화면과 저장이 버티는 칸 수. 넘으면 열지 않는다. */
const MAX_CELLS = 200000;
/** 1904년 기준으로 적힌 날짜를 1900년 기준으로 옮길 때 더할 날수 */
const DAYS_1904 = 1462;
const PIXELS_PER_POINT = 4 / 3;

const pixelsOfColumn = (characters: number) => Math.round(characters * 7 + 5);
const isTrue = (value: string | undefined) => value === "1" || value === "true";

const position = (ref: string): { row: number; column: number } | null => {
  const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref);
  return match ? { row: Number(match[2]) - 1, column: columnIndex(match[1]) } : null;
};

/** 글 묶음(<si>·<is>)의 글. 읽는 법 표시(rPh)는 뺀다. */
const richText = (node: TXmlNode | undefined): string =>
  (node?.children ?? []).map((one) => (one.name === "t" ? one.text : one.name === "r" ? richText(one) : "")).join("");

const isDatePattern = (pattern: string | undefined) => !!pattern && /[ymdhs]/i.test(pattern.replace(/"[^"]*"|\\.|\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, ""));

type TContext = TRuleContext & {
  strings: string[];
  styles: (TBookStyle | null)[];
  date1904: boolean;
  countCell: () => void;
};

const readCell = (node: TXmlNode, context: TContext): TBookCell => {
  const raw = child(node, "v")?.text ?? "";
  const cell: TBookCell = {};
  switch (node.attrs.t) {
    case "s":
      cell.v = context.strings[Number(raw)] ?? "";
      cell.t = CELL_TYPE.string;
      break;
    case "inlineStr":
      cell.v = richText(child(node, "is"));
      cell.t = CELL_TYPE.string;
      break;
    case "str":
    case "e":
    case "d":
      cell.v = raw;
      cell.t = CELL_TYPE.string;
      break;
    case "b":
      cell.v = isTrue(raw) ? 1 : 0;
      cell.t = CELL_TYPE.boolean;
      break;
    default:
      if (raw !== "" && Number.isFinite(Number(raw))) {
        cell.v = Number(raw);
        cell.t = CELL_TYPE.number;
      }
  }
  // 서식 번호가 없는 칸은 0번(그 파일의 기본 글꼴)이다
  const styleAt = Number(node.attrs.s ?? 0);
  const style = context.styles[styleAt];
  if (style) cell.s = `x${styleAt}`;
  if (context.date1904 && typeof cell.v === "number" && cell.t === CELL_TYPE.number && isDatePattern(style?.n?.pattern)) cell.v += DAYS_1904;
  return cell;
};

const readSheet = (id: string, name: string, xml: TXmlNode, context: TContext): TBookSheet => {
  const root = child(xml, "worksheet");
  const cells: TBookSheet["cellData"] = {};
  const rowData: TBookSheet["rowData"] = {};
  const shared: Record<string, { formula: string; row: number; column: number }> = {};

  let nextRow = 0;
  for (const line of childrenOf(child(root, "sheetData"), "row")) {
    const r = line.attrs.r ? Number(line.attrs.r) - 1 : nextRow;
    nextRow = r + 1;
    const height = Number(line.attrs.ht);
    if (height || isTrue(line.attrs.hidden)) {
      rowData[r] = { ...(height ? { h: Math.round(height * PIXELS_PER_POINT) } : {}), ...(isTrue(line.attrs.hidden) ? { hd: 1 } : {}) };
    }
    let nextColumn = 0;
    for (const node of childrenOf(line, "c")) {
      context.countCell();
      const c = position(node.attrs.r ?? "")?.column ?? nextColumn;
      nextColumn = c + 1;
      const cell = readCell(node, context);
      const formula = child(node, "f");
      if (formula) {
        const { t: kind, si } = formula.attrs;
        let text = formula.text.trim();
        if (kind === "shared" && text) shared[si] = { formula: text, row: r, column: c };
        else if (kind === "shared" && shared[si]) text = shiftFormula(shared[si].formula, r - shared[si].row, c - shared[si].column);
        if (text && standsAlone(text, context.names)) cell.f = `=${text}`;
      }
      if (cell.v !== undefined || cell.f || cell.s) (cells[r] = cells[r] || {})[c] = cell;
    }
  }

  const sheet = newSheet(id, name, cells);
  sheet.rowData = rowData;
  const lastRow = Math.max(-1, ...Object.keys(cells).map(Number), ...Object.keys(rowData).map(Number));
  sheet.rowCount = Math.max(sheet.rowCount, lastRow + 1);

  const format = child(root, "sheetFormatPr")?.attrs;
  sheet.defaultRowHeight = Math.round(Number(format?.defaultRowHeight || 0) * PIXELS_PER_POINT) || ROW_HEIGHT;
  sheet.defaultColumnWidth = format?.defaultColWidth ? pixelsOfColumn(Number(format.defaultColWidth)) : COLUMN_WIDTH;
  for (const { attrs } of childrenOf(child(root, "cols"), "col")) {
    const last = Math.min(Number(attrs.max), sheet.columnCount, 1000);
    for (let c = Number(attrs.min) - 1; c < last; c += 1) {
      sheet.columnData[c] = { ...(attrs.width ? { w: pixelsOfColumn(Number(attrs.width)) } : {}), ...(isTrue(attrs.hidden) ? { hd: 1 } : {}) };
    }
  }

  for (const { attrs } of childrenOf(child(root, "mergeCells"), "mergeCell")) {
    const [from, to] = (attrs.ref ?? "").split(":").map(position);
    if (!from || !to) continue;
    sheet.mergeData.push({ startRow: from.row, endRow: to.row, startColumn: from.column, endColumn: to.column });
    sheet.rowCount = Math.max(sheet.rowCount, to.row + 1);
    sheet.columnCount = Math.max(sheet.columnCount, to.column + 1);
  }

  const { filter } = readFilter(child(root, "autoFilter"), Object.keys(rowData).map(Number).filter((r) => rowData[r].hd));
  if (filter) {
    sheet.filter = filter;
    // 걸러져 숨은 줄은 손으로 숨긴 줄이 아니다. 필터를 풀면 다시 보여야 한다.
    for (const r of filter.cachedFilteredOut ?? []) delete rowData[r].hd;
  }
  const { conditions } = readConditions(root, context);
  if (conditions.length) sheet.conditions = conditions;
  const { validations } = readValidations(root, context.names);
  if (validations.length) sheet.validations = validations;

  const view = child(child(root, "sheetViews"), "sheetView");
  if (["0", "false"].includes(view?.attrs.showGridLines ?? "")) sheet.showGridlines = 0;
  const pane = child(view, "pane")?.attrs;
  if (pane && /^frozen/.test(pane.state ?? "")) {
    const [xSplit, ySplit] = [Number(pane.xSplit) || 0, Number(pane.ySplit) || 0];
    sheet.freeze = { xSplit, ySplit, startColumn: xSplit || -1, startRow: ySplit || -1 };
  }
  const { lines, ...print } = readPrint(root).print;
  if (lines !== printsLines(sheet)) Object.assign(print, { lines });
  if (Object.keys(print).length) sheet.print = print;
  return sheet;
};

const partPath = (target: string) => (target.startsWith("/") ? target.slice(1) : `xl/${target}`.replace(/[^/]+\/\.\.\//g, ""));

const xmlPart = async (zip: TZipReader, path: string) => (zip.has(path) ? parseXml(await zip.text(path)) : undefined);

/** 시트 파일이 가리키는 다른 파일에 있는 것: 링크의 주소, 메모, 그림, 차트. ids는 시트 이름(소문자)과 id */
const readAttached = async (zip: TZipReader, path: string, xml: TXmlNode, ids: Map<string, string>, sheet: TBookSheet) => {
  const relations = await relationsOf(zip, path);
  readLinks(child(xml, "worksheet"), relations, ids, sheet);
  const partsOf = (kind: string) => relations.filter((one) => one.kind === kind && !one.outside).map(({ target }) => target);

  const notes = new Map<string, TBookNote>();
  // 댓글은 옛 엑셀을 위한 메모와 짝이 있다. 메모에는 안내 글이 섞여 있어 댓글이 있으면 그것을 쓴다.
  for (const [kind, read] of [["comments", (node: TXmlNode) => readNotes(node, richText)], ["threadedComment", readThreads]] as const) {
    for (const part of partsOf(kind)) {
      const node = await xmlPart(zip, part);
      for (const note of node ? read(node) : []) notes.set(`${note.row}:${note.column}`, note);
    }
  }
  if (notes.size) sheet.notes = Array.from(notes.values());

  const pictures: TBookPicture[] = [];
  const charts: TBookChart[] = [];
  for (const part of partsOf("drawing")) {
    const node = await xmlPart(zip, part);
    const inside = node ? await relationsOf(zip, part) : [];
    for (const { chart, ...anchor } of node ? readFrames(node, inside) : []) {
      const xml = await xmlPart(zip, chart);
      const source = xml && readChart(xml, ids, sheet.id);
      // 엔진은 떠 있는 것을 번호로만 찾아, 책 전체에서 겹치지 않아야 한다
      if (source) charts.push({ id: `${sheet.id}c${charts.length + 1}`, ...source, ...placeOf(sheet, anchor) });
    }
    for (const found of node ? readDrawing(node, inside) : []) {
      if (zip.has(found.media)) pictures.push(pictureOf(sheet, `p${pictures.length + 1}`, found, await zip.bytes(found.media)));
    }
  }
  if (pictures.length) sheet.pictures = pictures;
  if (charts.length) sheet.charts = charts;
};

/** @throws Error 엑셀 파일이 아니거나(XLSX_INVALID·ZIP_…) 너무 크다(XLSX_TOO_LARGE) */
export const readXlsx = async (bytes: Uint8Array): Promise<TBook> => {
  const zip = openZip(bytes);
  const workbook = child(await xmlPart(zip, "xl/workbook.xml"), "workbook");
  const links = child(await xmlPart(zip, "xl/_rels/workbook.xml.rels"), "Relationships");
  if (!workbook || !links) throw new Error("XLSX_INVALID");

  const targets = new Map(links.children.map(({ attrs }) => [attrs.Id, attrs]));
  const pathOf = (kind: string) => {
    const link = links.children.find(({ attrs }) => attrs.Type?.endsWith(`/${kind}`));
    return link ? partPath(link.attrs.Target) : "";
  };
  const strings = child(await xmlPart(zip, pathOf("sharedStrings")), "sst")?.children.map(richText) ?? [];
  const theme = readTheme(await xmlPart(zip, pathOf("theme")));
  const styleSheet = await xmlPart(zip, pathOf("styles"));
  const styles = readStyles(styleSheet, theme);
  const names = new Set((child(workbook, "definedNames")?.children ?? []).map(({ attrs }) => (attrs.name ?? "").toLowerCase()));

  let cellCount = 0;
  const context: TContext = {
    strings,
    styles,
    names,
    theme,
    extras: readExtraStyles(styleSheet, theme),
    date1904: isTrue(child(workbook, "workbookPr")?.attrs.date1904),
    countCell: () => {
      cellCount += 1;
      if (cellCount > MAX_CELLS) throw new Error("XLSX_TOO_LARGE");
    },
  };

  const sheets: TBookSheet[] = [];
  const files: { path: string; xml: TXmlNode }[] = [];
  for (const { attrs } of childrenOf(child(workbook, "sheets"), "sheet")) {
    const link = targets.get(attrs.id);
    if (!link?.Type?.endsWith("/worksheet")) continue; // 차트만 있는 시트
    const path = partPath(link.Target);
    const xml = await xmlPart(zip, path);
    if (!xml) continue;
    const sheet = readSheet(`s${sheets.length + 1}`, attrs.name ?? `Sheet${sheets.length + 1}`, xml, context);
    if (attrs.state && attrs.state !== "visible") sheet.hidden = 1;
    sheets.push(sheet);
    files.push({ path, xml });
  }
  const ids = new Map(sheets.map((sheet) => [sheet.name.toLowerCase(), sheet.id]));
  for (const [at, { path, xml }] of Array.from(files.entries())) await readAttached(zip, path, xml, ids, sheets[at]);
  for (const { attrs, text } of childrenOf(child(workbook, "definedNames"), "definedName")) {
    const head = attrs.name === "_xlnm.Print_Titles" ? readPrintTitles(text) : null;
    // 번호(localSheetId)는 파일에 적힌 시트의 차례다. 차트만 있는 시트가 있으면 어긋나므로 이름으로 찾는다.
    const sheet = head ? sheets.find(({ id }) => id === ids.get(text.replace(/!.*$/, "").replace(/^'|'$/g, "").replace(/''/g, "'").toLowerCase())) : undefined;
    if (sheet && head) sheet.print = { ...sheet.print, head };
  }
  if (!sheets.length) throw new Error("XLSX_INVALID");
  if (sheets.every((sheet) => sheet.hidden)) sheets[0].hidden = 0;

  return {
    id: "book",
    sheetOrder: sheets.map((sheet) => sheet.id),
    sheets: Object.fromEntries(sheets.map((sheet) => [sheet.id, sheet])),
    styles: Object.fromEntries(styles.flatMap((style, i) => (style ? [[`x${i}`, style]] : []))),
  };
};
