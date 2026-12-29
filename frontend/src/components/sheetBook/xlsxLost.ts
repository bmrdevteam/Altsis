/**
 * 시트 편집기로 저장하면 사라지는 것 찾기. 편집기는 읽은 것(xlsxRead.ts)만 다시 적으므로, 파일 안에서 읽지 않는 것을 센다.
 * 읽지도 않고 무엇인지도 모르는 것은 「other」로 센다. 모르는 것을 없다고 하지 않는다.
 */
import { standsAlone } from "./formula";
import { child, childrenOf, parseXml, TXmlNode } from "./xml";
import { readLinks, relationsOf, TRelation } from "./xlsxLinks";
import { isOwnChart, readChart } from "./xlsxCharts";
import { readDrawing, readFrames } from "./xlsxPictures";
import { readPrint, readPrintTitles } from "./xlsxPrint";
import { readConditions, readFilter, TRuleContext } from "./xlsxRules";
import { readExtraStyles } from "./xlsxStyles";
import { readValidations } from "./xlsxValidations";
import { openZip, TZipReader } from "./zip";

export const LOST_KINDS = [
  "formula", "chart", "chartLook", "pivot", "picture", "memo", "condition", "validation", "link", "filter", "table", "macro",
  "sparkline", "name", "array", "outline", "protection", "print", "rich", "style", "outside", "control", "other",
] as const;
export type TLostKind = (typeof LOST_KINDS)[number];
export type TLost = { kind: TLostKind; count: number };

const SHEET = /^xl\/worksheets\/[^/]+\.xml$/;
const DRAWING = /^xl\/drawings\/drawing[^/]*\.xml$/;
/** 읽는 파일과, 없어져도 엑셀에서 보이는 것이 같은 파일(문서 정보·계산 순서·인쇄기 설정) */
const PLAIN_PART =
  /(^|\/)_rels\/|^\[Content_Types\]\.xml$|^(docProps|docMetadata|customXml)\/|^xl\/(workbook|styles|sharedStrings|calcChain)\.xml$|^xl\/(theme|printerSettings|persons)\/|^xl\/(customProperty\d*\.bin|xmlMaps\.xml)$|^\[trash\]\//i;
/** 파일 하나가 하나인 것. 차트의 딸린 파일처럼 다른 줄이 세는 것은 0으로 센다. */
const COUNTED_PARTS: [RegExp, TLostKind | null][] = [
  // 읽는 차트인지는 놓인 자리까지 보아야 안다(countCharts)
  [/^xl\/charts\/chartex\d*\.xml$/i, "chart"],
  [/^xl\/charts\//i, null],
  [/^xl\/pivotTables\//i, "pivot"],
  [/^xl\/pivotCache\//i, null],
  [/^xl\/tables\//i, "table"],
  [/^xl\/(externalLinks|queryTables)\/|^xl\/connections\.xml$/i, "outside"],
  [/^xl\/vbaProject\.bin$/i, "macro"],
  [/^xl\/(comments\d*|comments\/[^/]+)\.xml$/i, null],
  [/^xl\/threadedComments\//i, null],
  [/^xl\/(media|drawings)\//i, null],
  [/^xl\/(ctrlProps\/[^/]+|activeX\/[^/]+\.xml|embeddings\/[^/]+)$/i, "control"],
  [/^xl\/activeX\//i, null],
  [/^xl\/chartsheets\//i, null],
];

/** 시트에서 읽는 것과, 없어져도 보이는 것이 같은 것 */
const PLAIN_ELEMENT = new Set([
  "sheetPr", "dimension", "sheetViews", "sheetFormatPr", "cols", "sheetData", "mergeCells", "pageMargins", "phoneticPr",
  "ignoredErrors", "sheetCalcPr", "customProperties", "legacyDrawing", "legacyDrawingHF", "drawing", "tableParts", "extLst", "pageSetup", "headerFooter",
  "sortState", "autoFilter", "conditionalFormatting", "customSheetViews", "controls", "oleObjects", "AlternateContent",
  "dataValidations", "hyperlinks", "printOptions",
]);
const COUNTED_ELEMENT: Record<string, { kind: TLostKind }> = {
  sheetProtection: { kind: "protection" },
  protectedRanges: { kind: "protection" },
  rowBreaks: { kind: "print" },
  colBreaks: { kind: "print" },
  picture: { kind: "picture" },
};
/** 엑셀 2010 뒤에 더해진 것은 extLst 안에 든다 */
const EXTENSIONS: [RegExp, TLostKind][] = [
  [/<(?:\w+:)?sparklineGroup\b/g, "sparkline"],
  [/<(?:\w+:)?conditionalFormatting\b/g, "condition"],
];
/** 맥 엑셀이 넣는 화면 배율과, 따로 읽는 입력 제한 */
const PLAIN_EXTENSION = /^(PLV|dataValidations)$/;
const HIDDEN_NAME = /^_xlnm\._FilterDatabase$/i;
const PRINT_NAME = /^_xlnm\.Print_/i;

const countOf = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** 값으로만 남는 수식의 수. 끌어 채운 수식은 첫 칸에만 글이 있고 나머지는 번호(si)로 가리킨다. */
const countLostFormulas = (cells: string, names: Set<string>): number => {
  const shared = new Set<string>();
  let count = 0;
  for (const [, attrs, text = ""] of Array.from(cells.matchAll(/<(?:\w+:)?f\b([^>]*?)(?:\/>|>([^<]*)<)/g))) {
    const si = /\bsi="(\d+)"/.exec(attrs)?.[1] ?? "";
    const isLost = text ? !standsAlone(text, names) : shared.has(si);
    if (isLost) count += 1;
    if (isLost && si) shared.add(si);
  }
  return count;
};

/** 시트 한 장. 칸이 든 큰 덩어리(sheetData)는 글로만 훑고 나머지를 읽는다. */
const readSheetLost = (xml: string, rules: TRuleContext, relations: TRelation[], sheets: Map<string, string>, add: (kind: TLostKind, count: number) => void) => {
  const from = xml.search(/<(?:\w+:)?sheetData\b/);
  const close = /<\/(?:\w+:)?sheetData>/.exec(xml);
  const to = close ? close.index + close[0].length : from;
  const cells = from < 0 ? "" : xml.slice(from, to);
  const rest = from < 0 ? xml : xml.slice(0, from) + xml.slice(to);
  add("formula", countLostFormulas(cells, rules.names));
  add("array", countOf(cells, /<(?:\w+:)?f\b[^>]*\bt="(?:array|dataTable)"/g));
  add("rich", countOf(cells, /<(?:\w+:)?is>(?:(?!<\/(?:\w+:)?is>)[\s\S])*?<(?:\w+:)?rPr\b/g));
  add("outline", /<(?:\w+:)?(?:row|col)\b[^>]*\boutlineLevel="[1-9]/.test(xml) ? 1 : 0);

  const root = child(parseXml(rest), "worksheet");
  if (!root) return add("other", 1);
  for (const node of root.children) {
    const counted = COUNTED_ELEMENT[node.name];
    // 빈 잠금 표시는 잠그지 않은 것이다
    if (counted?.kind === "protection" && !Object.keys(node.attrs).length && !node.children.length) continue;
    if (counted) add(counted.kind, 1);
    else if (!PLAIN_ELEMENT.has(node.name)) add("other", 1);
  }
  add("filter", readFilter(child(root, "autoFilter"), []).lost ? 1 : 0);
  add("condition", readConditions(root, rules).lost);
  add("print", readPrint(root).lost ? 1 : 0);
  add("validation", readValidations(root, rules.names).lost);
  add("link", readLinks(root, relations, sheets));
  // 줄과 칸 전체에 입힌 서식은 빈 칸에도 있는데, 편집기는 칸마다의 서식만 안다
  const lines = countOf(cells, /<(?:\w+:)?row\b[^>]*\bcustomFormat="(?:1|true)"/g) + countOf(rest, /<(?:\w+:)?col\b[^>]*\bstyle="[1-9]/g);
  add("style", lines + (child(child(root, "sheetPr"), "tabColor") ? 1 : 0));
  const extras = childrenOf(child(root, "extLst"), "ext").filter(({ children }) => children.some(({ name }) => !PLAIN_EXTENSION.test(name)));
  if (!extras.length) return undefined;
  const text = rest.slice(rest.search(/<(?:\w+:)?extLst\b/));
  const counts = EXTENSIONS.map(([pattern, kind]) => {
    const count = countOf(text, pattern);
    add(kind, count);
    return count;
  });
  return add("other", counts.some(Boolean) ? 0 : 1);
};

/** 읽지 않는 서식: 글자 돌리기·들여쓰기·줄여 맞추기, 무늬·그러데이션 바탕, 대각선, 위·아래 첨자 */
const countStyles = (xml: string): number => {
  const cells = /<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(xml)?.[0] ?? "";
  const own = xml.replace(/<(?:\w+:)?dxfs\b[\s\S]*?<\/(?:\w+:)?dxfs>/, "");
  return (
    countOf(cells, /\b(?:textRotation|indent)="[1-9]\d*"|\bshrinkToFit="(?:1|true)"/g) +
    countOf(own, /<(?:\w+:)?gradientFill\b|patternType="(?!none|solid|gray125)\w+"|\bdiagonal(?:Up|Down)="(?:1|true)"|<(?:\w+:)?vertAlign\b/g)
  );
};

/** 읽지 못하는 차트와, 읽지만 우리가 모르는 꾸밈(축 이름·값 이름표·추세선…)이 있을 수 있는 차트 */
const countCharts = async (zip: TZipReader, sheets: Map<string, string>, add: (kind: TLostKind, count: number) => void) => {
  const placed = new Set<string>();
  for (const name of zip.names.filter((one) => DRAWING.test(one))) readFrames(parseXml(await zip.text(name)), await relationsOf(zip, name)).forEach(({ chart }) => placed.add(chart));
  for (const name of zip.names.filter((one) => /^xl\/charts\/chart\d*\.xml$/i.test(one))) {
    const xml = await zip.text(name);
    if (!placed.has(name) || !readChart(parseXml(xml), sheets, "")) add("chart", 1);
    else if (!isOwnChart(xml)) add("chartLook", 1);
  }
};

/** @throws Error 엑셀 파일이 아니다(ZIP_…) */
export const lostInXlsx = async (bytes: Uint8Array): Promise<TLost[]> => {
  const zip = openZip(bytes);
  const counts = new Map<TLostKind, number>();
  const add = (kind: TLostKind, count: number) => {
    if (count) counts.set(kind, (counts.get(kind) ?? 0) + count);
  };

  const book = zip.has("xl/workbook.xml") ? child(parseXml(await zip.text("xl/workbook.xml")), "workbook") : undefined;
  const names = childrenOf(child(book, "definedNames"), "definedName").map(({ attrs }) => attrs.name ?? "");
  const sheets = new Map(childrenOf(child(book, "sheets"), "sheet").map(({ attrs }) => [(attrs.name ?? "").toLowerCase(), attrs.name]));
  const known = new Set(names.map((name) => name.toLowerCase()));

  const styles = zip.has("xl/styles.xml") ? await zip.text("xl/styles.xml") : "";
  // 테마 색은 옮길 수 있는지만 보면 되어 자리만 채운다
  const theme = Array.from({ length: 12 }, () => "000000");
  const rules: TRuleContext = { names: known, theme, extras: styles ? readExtraStyles(parseXml(styles), theme) : [] };

  for (const name of zip.names) {
    if (SHEET.test(name)) readSheetLost(await zip.text(name), rules, await relationsOf(zip, name), sheets, add);
    else if (DRAWING.test(name)) {
      const xml = await zip.text(name);
      add("picture", countOf(xml, /<(?:\w+:)?(?:pic|sp|cxnSp)[\s>]/g) - readDrawing(parseXml(xml), await relationsOf(zip, name)).length);
    } else if (/^xl\/threadedComments\//i.test(name)) add("memo", countOf(await zip.text(name), /<(?:\w+:)?threadedComment\s/g));
    else if (!PLAIN_PART.test(name)) {
      const counted = COUNTED_PARTS.find(([pattern]) => pattern.test(name));
      const kind = counted ? counted[1] : "other";
      if (kind) add(kind, 1);
    }
  }
  await countCharts(zip, sheets, add);
  if (zip.has("xl/sharedStrings.xml")) {
    add("rich", countOf(await zip.text("xl/sharedStrings.xml"), /<(?:\w+:)?si>(?:(?!<\/(?:\w+:)?si>)[\s\S])*?<(?:\w+:)?rPr\b/g));
  }
  if (styles) add("style", countStyles(styles));
  const isLostPrint = ({ attrs, text }: TXmlNode) => PRINT_NAME.test(attrs.name ?? "") && !(attrs.name === "_xlnm.Print_Titles" && readPrintTitles(text));
  add("print", childrenOf(child(book, "definedNames"), "definedName").some(isLostPrint) ? 1 : 0);
  add("name", names.filter((name) => !PRINT_NAME.test(name) && !HIDDEN_NAME.test(name)).length);
  add("protection", Object.keys(child(book, "workbookProtection")?.attrs ?? {}).length ? 1 : 0);
  return LOST_KINDS.flatMap((kind) => (counts.has(kind) ? [{ kind, count: counts.get(kind) as number }] : []));
};
