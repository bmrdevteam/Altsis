/** xlsx의 차트(charts/chartN.xml)를 시트 문서의 것과 서로 옮긴다. 옮길 수 없는 차트는 읽지 않는다. */
import { rangeName, rangeOfName, TBookRange, TChartKind, TChartSeries, TChartSource } from "./book";
import { colorAt, TChartData } from "./chart";
import { child, childrenOf, isOn, TXmlNode, xmlText } from "./xml";

/** 우리가 적은 차트. 엑셀이 다시 저장하면 이 표시가 빠지고, 그때는 우리가 모르는 꾸밈이 있을 수 있다 */
const MARK = "<!--altsis-->";
export const isOwnChart = (xml: string) => xml.includes(MARK);

const CHART = "http://schemas.openxmlformats.org/drawingml/2006/chart";
const DRAWING = "http://schemas.openxmlformats.org/drawingml/2006/main";
const PLOTS = /Chart$/;

/* ── 읽기 ── */

/** 「'시트 이름'!$A$1:$B$2」 */
const refOf = (text: string | undefined): { sheet: string; range: TBookRange } | null => {
  const match = /^(?:'((?:[^']|'')+)'|([^'!()[\]]+))!([^!,()]+)$/.exec(text?.trim() ?? "");
  const range = match && rangeOfName(match[3]);
  return match && range ? { sheet: (match[1] ?? match[2]).replace(/''/g, "'").toLowerCase(), range } : null;
};
const formulaIn = (node: TXmlNode | undefined) => (child(node, "strRef") ?? child(node, "numRef"))?.children.find(({ name }) => name === "f")?.text;
/** 글 꾸밈을 뺀 글 */
const plainText = (node: TXmlNode | undefined): string => (node?.children ?? []).map((one) => (one.name === "t" || one.name === "v" ? one.text : one.name === "f" ? "" : plainText(one))).join("");

const kindOf = (plot: TXmlNode): TChartKind | null => {
  const grouping = child(plot, "grouping")?.attrs.val ?? "standard";
  const isSide = child(plot, "barDir")?.attrs.val === "bar";
  switch (plot.name) {
    case "barChart":
      if (grouping === "stacked") return isSide ? null : "barStacked";
      return grouping === "percentStacked" ? null : isSide ? "barSide" : "bar";
    case "lineChart":
      return grouping === "standard" ? "line" : null;
    case "areaChart":
      return grouping === "standard" ? "area" : null;
    case "pieChart":
      return "pie";
    case "doughnutChart":
      return "doughnut";
    default:
      return null;
  }
};

/** @param sheetIds 시트 이름(소문자)과 id. own은 차트가 놓인 시트의 id */
export const readChart = (xml: TXmlNode, sheetIds: Map<string, string>, own: string): TChartSource | null => {
  const chart = child(child(xml, "chartSpace"), "chart");
  const area = child(chart, "plotArea");
  const plots = (area?.children ?? []).filter(({ name }) => PLOTS.test(name));
  const kind = plots.length === 1 ? kindOf(plots[0]) : null;
  if (!kind) return null;

  const sheets = new Set<string>();
  let isWhole = true;
  const take = (formula: string | undefined): TBookRange | undefined => {
    const found = refOf(formula);
    if (!found) {
      isWhole = false;
      return undefined;
    }
    sheets.add(found.sheet);
    return found.range;
  };
  let categories: TBookRange | undefined;
  let firstName = "";
  const series = childrenOf(plots[0], "ser").flatMap((node, i): TChartSeries[] => {
    const [tx, cat, val, fill] = [child(node, "tx"), child(node, "cat"), child(node, "val"), child(child(node, "spPr"), kind === "line" ? "ln" : "solidFill")];
    const values = take(formulaIn(val));
    if (cat && !i) categories = take(formulaIn(cat));
    const name = tx && (child(tx, "strRef") ? take(formulaIn(tx)) : plainText(tx));
    if (!i) firstName = plainText(tx);
    const color = child(kind === "line" ? child(fill, "solidFill") : fill, "srgbClr")?.attrs.val;
    return values ? [{ ...(name && { name }), values, ...(color && /^[\da-f]{6}$/i.test(color) && `#${color.toLowerCase()}` !== colorAt(i) && { color: `#${color.toLowerCase()}` }) }] : [];
  });
  const sheet = Array.from(sheets).map((name) => sheetIds.get(name));
  if (!isWhole || !series.length || sheet.length !== 1 || !sheet[0]) return null;
  // 제목을 적지 않은 계열 하나짜리 차트에는 엑셀이 계열 이름을 제목으로 보인다
  const title = child(chart, "title") ? plainText(child(child(chart, "title"), "tx")) || firstName : !isOn(child(chart, "autoTitleDeleted")) && series.length === 1 ? firstName : "";
  return { kind, title: title.trim(), ...(sheet[0] !== own && { sheet: sheet[0] }), ...(categories && { categories }), series };
};

/* ── 쓰기 ── */

const absolute = (name: string) => name.replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
const value = (name: string, val: string | number) => `<c:${name} val="${val}"/>`;
/** @param alpha 진하기(%). 없으면 다 칠한다 */
const fillXml = (color: string, alpha?: number) => `<a:solidFill><a:srgbClr val="${color.slice(1).toUpperCase()}">${alpha ? `<a:alpha val="${alpha * 1000}"/>` : ""}</a:srgbClr></a:solidFill>`;
const strings = (formula: string, texts: string[]) =>
  `<c:strRef><c:f>${xmlText(formula)}</c:f><c:strCache>${value("ptCount", texts.length)}${texts.map((text, i) => `<c:pt idx="${i}"><c:v>${xmlText(text)}</c:v></c:pt>`).join("")}</c:strCache></c:strRef>`;
const numbers = (formula: string, values: (number | null)[]) =>
  `<c:numRef><c:f>${xmlText(formula)}</c:f><c:numCache><c:formatCode>General</c:formatCode>${value("ptCount", values.length)}` +
  `${values.map((one, i) => (one === null ? "" : `<c:pt idx="${i}"><c:v>${one}</c:v></c:pt>`)).join("")}</c:numCache></c:numRef>`;

const BAR = [1, 2] as const;
const axisXml = (isSide: boolean) => {
  const [category, amount] = BAR;
  const line = `<c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>`;
  const marks = (labels: string) => `${value("majorTickMark", "none")}${value("minorTickMark", "none")}${value("tickLblPos", labels)}`;
  return (
    // 가로 막대는 첫 항목이 맨 위에 오게 뒤집고, 값 축은 아래에 둔다
    `<c:catAx>${value("axId", category)}<c:scaling>${value("orientation", isSide ? "maxMin" : "minMax")}</c:scaling>${value("delete", 0)}${value("axPos", isSide ? "l" : "b")}<c:numFmt formatCode="General" sourceLinked="1"/>${marks("low")}` +
    `${value("crossAx", amount)}${value("crosses", "autoZero")}${value("auto", 1)}${value("lblAlgn", "ctr")}${value("lblOffset", 100)}${value("noMultiLvlLbl", 0)}</c:catAx>` +
    `<c:valAx>${value("axId", amount)}<c:scaling>${value("orientation", "minMax")}</c:scaling>${value("delete", 0)}${value("axPos", isSide ? "b" : "l")}${line}<c:numFmt formatCode="General" sourceLinked="1"/>${marks("nextTo")}` +
    `${value("crossAx", category)}${value("crosses", isSide ? "max" : "autoZero")}${value("crossBetween", "between")}</c:valAx>`
  );
};

/** @param sheetName 자료가 있는 시트의 이름 */
export const chartXml = ({ kind, title, categories, series }: TChartSource, data: TChartData, sheetName: string): string => {
  const at = (range: TBookRange) => `'${sheetName.replace(/'/g, "''")}'!${absolute(rangeName(range))}`;
  const isRound = kind === "pie" || kind === "doughnut";
  const isBar = /^bar/.test(kind);
  const labels = (percent: boolean) =>
    `<c:dLbls>${percent ? `<c:spPr><a:noFill/></c:spPr><c:txPr><a:bodyPr/><a:p><a:pPr><a:defRPr b="1">${fillXml("#ffffff")}</a:defRPr></a:pPr><a:endParaRPr lang="ko-KR"/></a:p></c:txPr>` : ""}` +
    `${value("showLegendKey", 0)}${value("showVal", 0)}${value("showCatName", 0)}${value("showSerName", 0)}${value("showPercent", percent ? 1 : 0)}${value("showBubbleSize", 0)}</c:dLbls>`;
  // 원과 도넛은 첫 계열만 그린다(SheetChart). 엑셀은 계열마다 고리를 겹쳐 그려 모양이 달라진다
  const sers = (isRound ? data.series.slice(0, 1) : data.series)
    .map(({ name, values, color: own }, i) => {
      const source = series[i];
      const color = own ?? colorAt(i);
      const tx = !source.name ? "" : typeof source.name === "string" ? `<c:tx><c:v>${xmlText(source.name)}</c:v></c:tx>` : `<c:tx>${strings(at(source.name), [name])}</c:tx>`;
      const look = isRound ? "" : kind === "line" ? `<c:spPr><a:ln w="28575" cap="rnd">${fillXml(color)}<a:round/></a:ln></c:spPr>` : kind === "area" ? `<c:spPr>${fillXml(color, 35)}<a:ln w="28575">${fillXml(color)}</a:ln></c:spPr>` : `<c:spPr>${fillXml(color)}</c:spPr>`;
      const marker = kind === "line" ? `<c:marker>${value("symbol", "circle")}${value("size", 6)}<c:spPr>${fillXml(color)}<a:ln>${fillXml(color)}</a:ln></c:spPr></c:marker>` : "";
      const slices = isRound ? values.map((_, slice) => `<c:dPt>${value("idx", slice)}${value("bubble3D", 0)}<c:spPr>${fillXml(colorAt(slice))}<a:ln w="9525">${fillXml("#ffffff")}</a:ln></c:spPr></c:dPt>`).join("") : "";
      return (
        `<c:ser>${value("idx", i)}${value("order", i)}${tx}${look}${isBar ? value("invertIfNegative", 0) : ""}${marker}${slices}` +
        `${categories ? `<c:cat>${strings(at(categories), data.categories)}</c:cat>` : ""}<c:val>${numbers(at(source.values), values)}</c:val>${kind === "line" ? value("smooth", 0) : ""}</c:ser>`
      );
    })
    .join("");
  const axes = `${value("axId", BAR[0])}${value("axId", BAR[1])}`;
  const plot = {
    bar: () =>
      `<c:barChart>${value("barDir", kind === "barSide" ? "bar" : "col")}${value("grouping", kind === "barStacked" ? "stacked" : "clustered")}${value("varyColors", 0)}${sers}${value("gapWidth", 45)}${kind === "barStacked" ? value("overlap", 100) : ""}${axes}</c:barChart>`,
    line: () => `<c:lineChart>${value("grouping", "standard")}${value("varyColors", 0)}${sers}${value("marker", 1)}${axes}</c:lineChart>`,
    area: () => `<c:areaChart>${value("grouping", "standard")}${value("varyColors", 0)}${sers}${axes}</c:areaChart>`,
    pie: () => `<c:pieChart>${value("varyColors", 1)}${sers}${labels(true)}${value("firstSliceAng", 0)}</c:pieChart>`,
    doughnut: () => `<c:doughnutChart>${value("varyColors", 1)}${sers}${labels(true)}${value("firstSliceAng", 0)}${value("holeSize", 55)}</c:doughnutChart>`,
  }[isBar ? "bar" : (kind as "line" | "area" | "pie" | "doughnut")]();
  const heading = title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="ko-KR" sz="1400" b="1"/><a:t>${xmlText(title)}</a:t></a:r></a:p></c:rich></c:tx>${value("overlay", 0)}</c:title>`
    : "";
  return (
    `<c:chartSpace xmlns:c="${CHART}" xmlns:a="${DRAWING}">${MARK}${value("roundedCorners", 0)}<c:chart>${heading}${value("autoTitleDeleted", title ? 0 : 1)}` +
    `<c:plotArea><c:layout/>${plot}${isRound ? "" : axisXml(kind === "barSide")}</c:plotArea>` +
    `${isRound || series.length > 1 ? `<c:legend>${value("legendPos", "b")}${value("overlay", 0)}</c:legend>` : ""}${value("plotVisOnly", 1)}${value("dispBlanksAs", "gap")}</c:chart>` +
    `<c:spPr>${fillXml("#ffffff")}<a:ln w="9525">${fillXml("#d9d9d9")}</a:ln></c:spPr></c:chartSpace>`
  );
};
