/** xlsx의 입력 제한(dataValidations)을 시트 문서의 것과 서로 옮긴다 */
import { rangeName, rangeOfName, TBookRange, TBookValidation, TCompare, TValidationType } from "./book";
import { standsAlone } from "./formula";
import { child, childrenOf, TXmlNode, xmlText } from "./xml";

const TYPES: TValidationType[] = ["list", "whole", "decimal", "date", "time", "textLength", "custom"];
const STYLES = ["information", "stop", "warning"];
const isYes = (value: string | undefined) => value === "1" || value === "true";
const isPlain = (text: string) => text !== "" && Number.isFinite(Number(text));

/** 파일의 수식 → 엔진의 것. 옮길 수 없으면 null */
const readFormula = (type: TValidationType, node: TXmlNode | undefined, names: Set<string>): string | null | undefined => {
  const text = node?.text.trim();
  if (!text) return undefined;
  if (type === "list" && /^"[\s\S]*"$/.test(text)) return text.slice(1, -1).replace(/""/g, '"').split(",").map((one) => one.trim()).join(",");
  if (type !== "list" && isPlain(text)) return text;
  return standsAlone(text, names) ? `=${text}` : null;
};

const readOne = (node: TXmlNode, uid: string, names: Set<string>): TBookValidation | null => {
  const { type, operator, sqref = "", errorStyle, error, errorTitle, prompt, promptTitle } = node.attrs;
  const ranges = sqref.split(/\s+/).filter(Boolean).map(rangeOfName);
  const kind = TYPES.find((one) => one === type);
  if (!kind || !ranges.length || ranges.includes(null)) return null;
  const [formula1, formula2] = [readFormula(kind, child(node, "formula1"), names), readFormula(kind, child(node, "formula2"), names)];
  if (!formula1 || formula2 === null) return null;
  return {
    uid,
    ranges: ranges as TBookRange[],
    type: kind,
    ...(kind !== "list" && kind !== "custom" && { operator: (operator ?? "between") as TCompare }),
    formula1,
    ...(formula2 && { formula2 }),
    allowBlank: isYes(node.attrs.allowBlank),
    errorStyle: Math.max(0, STYLES.indexOf(errorStyle ?? "stop")),
    showErrorMessage: isYes(node.attrs.showErrorMessage),
    ...(error && { error }),
    ...(errorTitle && { errorTitle }),
    ...(isYes(node.attrs.showInputMessage) && { showInputMessage: true }),
    ...(prompt && { prompt }),
    ...(promptTitle && { promptTitle }),
  };
};

/** 무엇이든 적을 수 있고 안내 글도 없는 것은 없는 것과 같다 */
const isIdle = ({ attrs }: TXmlNode) => (!attrs.type || attrs.type === "none") && !attrs.prompt;

/** 다른 시트의 칸을 가리키는 것은 엑셀이 뒤에 더한 자리(extLst)에 모양을 달리해 적는다. 보통의 모양으로 편다 */
const readLater = (root: TXmlNode | undefined): TXmlNode[] =>
  childrenOf(child(root, "extLst"), "ext")
    .flatMap((ext) => childrenOf(child(ext, "dataValidations"), "dataValidation"))
    .map((node) => ({
      ...node,
      attrs: { ...node.attrs, sqref: child(node, "sqref")?.text ?? "" },
      children: node.children.map((one) => ({ ...one, text: child(one, "f")?.text ?? one.text })),
    }));

export const readValidations = (root: TXmlNode | undefined, names: Set<string>): { validations: TBookValidation[]; lost: number } => {
  const nodes = [...childrenOf(child(root, "dataValidations"), "dataValidation"), ...readLater(root)].filter((node) => !isIdle(node));
  const validations = nodes.flatMap((node, at) => readOne(node, `v${at + 1}`, names) ?? []);
  return { validations, lost: nodes.length - validations.length };
};

const formulaXml = (type: TValidationType, name: string, formula: string | undefined) => {
  if (formula === undefined || formula === "") return "";
  const text = formula.startsWith("=") ? formula.slice(1) : type === "list" ? `"${formula.replace(/"/g, '""')}"` : formula;
  return `<${name}>${xmlText(text)}</${name}>`;
};
const textXml = (name: string, value: string | undefined) => (value ? ` ${name}="${xmlText(value).replace(/\n/g, "_x000a_")}"` : "");

export const validationsXml = (validations: TBookValidation[]): string => {
  const known = validations.filter(({ type, formula1, ranges }) => TYPES.includes(type) && formula1 && ranges.length);
  if (!known.length) return "";
  const items = known.map(
    ({ type, operator, ranges, formula1, formula2, allowBlank = true, errorStyle = 1, showErrorMessage = true, errorTitle, error, showInputMessage, promptTitle, prompt }) =>
      `<dataValidation type="${type}"${errorStyle === 1 ? "" : ` errorStyle="${STYLES[errorStyle]}"`}${operator && operator !== "between" && type !== "list" ? ` operator="${operator}"` : ""}` +
      `${allowBlank ? ' allowBlank="1"' : ""}${showInputMessage ? ' showInputMessage="1"' : ""}${showErrorMessage ? ' showErrorMessage="1"' : ""}` +
      `${textXml("errorTitle", errorTitle)}${textXml("error", error)}${textXml("promptTitle", promptTitle)}${textXml("prompt", prompt)} sqref="${ranges.map(rangeName).join(" ")}">` +
      `${formulaXml(type, "formula1", formula1)}${formulaXml(type, "formula2", formula2)}</dataValidation>`,
  );
  return `<dataValidations count="${items.length}">${items.join("")}</dataValidations>`;
};
