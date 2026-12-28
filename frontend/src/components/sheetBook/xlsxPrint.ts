/** xlsx의 인쇄 설정(방향·너비 맞춤·칸 선·되풀이할 줄)을 시트 문서의 것과 서로 옮긴다 */
import { printsLines, TBookPrint, TBookSheet } from "./book";
import { child, TXmlNode } from "./xml";

const A4 = 9;
const isYes = (value: string | undefined) => value === "1" || value === "true";

/** lost는 옮기지 못하는 설정(배율·머리글·가운데 맞춤 따위)이 있는가 */
export const readPrint = (root: TXmlNode | undefined): { print: TBookPrint; lost: boolean } => {
  const { orientation, scale, fitToWidth = "1", fitToHeight = "1" } = child(root, "pageSetup")?.attrs ?? {};
  const fits = isYes(child(child(root, "sheetPr"), "pageSetUpPr")?.attrs.fitToPage);
  const { gridLines, gridLinesSet, ...others } = child(root, "printOptions")?.attrs ?? {};
  const isWide = fits && fitToWidth === "1" && fitToHeight === "0";
  return {
    print: { ...(orientation === "landscape" && { landscape: true }), ...(isWide && { fit: true }), lines: isYes(gridLines) },
    lost:
      (fits ? !isWide : !!scale && scale !== "100") ||
      Object.values(others).some(isYes) ||
      !!child(root, "headerFooter")?.children.some(({ text }) => text.trim()),
  };
};

/** 되풀이할 줄(「표!$1:$2」)의 수. 맨 위 줄부터가 아니면 null */
export const readPrintTitles = (text: string): number | null => {
  const match = /!\$1:\$(\d+)$/.exec(text.trim());
  return match ? Number(match[1]) : null;
};

export const printParts = (sheet: Pick<TBookSheet, "print" | "showGridlines">): { properties: string; options: string; setup: string } => {
  const { landscape, fit } = sheet.print ?? {};
  return {
    properties: fit ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : "",
    options: printsLines(sheet) ? '<printOptions gridLines="1"/>' : "",
    setup:
      landscape || fit
        ? `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="${A4}" orientation="${landscape ? "landscape" : "portrait"}"${fit ? ' fitToWidth="1" fitToHeight="0"' : ""}/>`
        : "",
  };
};
