/** 글 편집기가 그대로 되읽는 HTML 조각. 표의 칸·글자 서식은 편집기가 저장하는 모양과 같게 적는다. */
export const SERIF = "'Noto Serif KR', serif";

export type TRun = { size?: number; color?: string; serif?: boolean; bold?: boolean };
export type TCell = {
  html: string;
  back?: string;
  /** 테두리 [두께 px, 색, 모양]. 없으면 그리지 않는다 */
  edge?: readonly [width: number, color: string, kind?: "solid" | "double" | "dashed"];
  pad?: number;
  valign?: "top" | "middle" | "bottom";
  span?: number;
  tall?: number;
  /** 칸 너비(px). 비워 둔 칸들이 남는 너비를 나눠 쓴다 */
  width?: number;
};

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** 이어진 빈칸은 화면에서 하나로 줄어든다. 써넣을 자리가 남도록 줄지 않는 빈칸으로 둔다 */
const roomy = (text: string) => text.replace(/ {2,}/g, (spaces) => "\u00a0".repeat(spaces.length));
const strong = (text: string) => escape(roomy(text)).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

export const run = (text: string, { size, color, serif, bold }: TRun = {}): string => {
  const css = [color && `color: ${color}`, size && `font-size: ${size}px`, serif && `font-family: ${SERIF}`].filter(Boolean).join("; ");
  const inner = bold ? `<strong>${escape(text.replace(/\*\*/g, ""))}</strong>` : strong(text);
  return css ? `<span style="${css}">${inner}</span>` : inner;
};

export type TAlign = "left" | "center" | "right";
export const para = (html: string, align: TAlign = "left", spacing?: number): string => {
  const css = [align !== "left" && `text-align: ${align}`, spacing && `line-height: ${spacing}`].filter(Boolean).join("; ");
  return css ? `<p style="${css}">${html}</p>` : `<p>${html}</p>`;
};

const cell = ({ html, back, edge, pad, valign, span, tall, width }: TCell): string => {
  const [thick, color, kind = "solid"] = edge ?? [1, "transparent", "none"];
  const css = [
    back && `background-color: ${back}`,
    valign && `vertical-align: ${valign}`,
    `border-width: ${thick}px; border-style: ${kind}; border-color: ${color}`,
    pad !== undefined && `padding: ${pad}px`,
  ].filter(Boolean);
  const attributes = [`colspan="${span ?? 1}"`, `rowspan="${tall ?? 1}"`, width && `colwidth="${width}"`, `style="${css.join("; ")}"`];
  return `<td ${attributes.filter(Boolean).join(" ")}>${html}</td>`;
};

export const table = (rows: TCell[][]): string => `<table><tbody>${rows.map((row) => `<tr>${row.map(cell).join("")}</tr>`).join("")}</tbody></table>`;
