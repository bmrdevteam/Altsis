/**
 * xlsx의 서식표(styles.xml)와 시트 문서의 서식을 서로 옮긴다.
 * 두 방향이 같은 표(정렬 이름·선 이름)를 쓰므로 한 파일에 둔다.
 */
import { TBookColor, TBookLine, TBookStyle, TConditionStyle, WRAP } from "./book";
import { child, childrenOf, isOn, TXmlNode, xmlText } from "./xml";

const HORIZONTAL = ["", "left", "center", "right", "justify", "justify", "distributed"];
const VERTICAL = ["", "top", "center", "bottom"];
/** 엔진의 선 번호 순서 */
const LINES = [
  "none", "thin", "hair", "dotted", "dashed", "dashDot", "dashDotDot", "double",
  "medium", "mediumDashed", "mediumDashDot", "mediumDashDotDot", "slantDashDot", "thick",
];
const SIDES = [["l", "left"], ["r", "right"], ["t", "top"], ["b", "bottom"]] as const;

/** 번호로만 적히는 기본 표시 형식. 14번(짧은 날짜)은 엑셀이 나라에 맞춰 보이므로 우리 날짜 꼴로 둔다. */
const BUILT_IN: Record<number, string> = {
  1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 11: "0.00E+00", 12: "# ?/?", 13: "# ??/??",
  14: "yyyy-mm-dd", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm",
  21: "h:mm:ss", 22: "yyyy-mm-dd h:mm", 37: "#,##0 ;(#,##0)", 38: "#,##0 ;[Red](#,##0)", 39: "#,##0.00;(#,##0.00)",
  40: "#,##0.00;[Red](#,##0.00)", 45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss.0", 48: "##0.0E+0", 49: "@",
};
const FIRST_CUSTOM = 164;

const INDEXED =
  "000000 ffffff ff0000 00ff00 0000ff ffff00 ff00ff 00ffff 000000 ffffff ff0000 00ff00 0000ff ffff00 ff00ff 00ffff 800000 008000 000080 808000 800080 008080 c0c0c0 808080 9999ff 993366 ffffcc ccffff 660066 ff8080 0066cc ccccff 000080 ff00ff ffff00 00ffff 800080 800000 008080 0000ff 00ccff ccffff ccffcc ffff99 99ccff ff99cc cc99ff ffcc99 3366ff 33cccc 99cc00 ffcc00 ff9900 ff6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333".split(" ");

/** 색을 밝게(+)·어둡게(-). 엑셀은 명도만 바꾸지만, 섞어도 눈으로 구분되지 않을 만큼 가깝다. */
const tinted = (hex: string, tint: number): string => {
  if (!tint) return `#${hex}`;
  const toward = tint > 0 ? 255 : 0;
  const parts = [0, 2, 4].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(value + (toward - value) * Math.min(1, Math.abs(tint)));
  });
  return `#${parts.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
};

/** 테마 색표. 서식의 번호는 밝은 바탕·어두운 글 순서가 파일에 적힌 순서와 엇갈린다. */
export const readTheme = (theme: TXmlNode | undefined): string[] => {
  const scheme = child(child(child(theme, "theme"), "themeElements"), "clrScheme");
  const colors = (scheme?.children ?? []).map((one) => {
    const [color] = one.children;
    return (color?.attrs.lastClr || color?.attrs.val || "000000").toLowerCase();
  });
  const [dark1, light1, dark2, light2, ...rest] = colors;
  return colors.length < 4 ? [] : [light1, dark1, light2, dark2, ...rest];
};

export const colorOf = (node: TXmlNode | undefined, theme: string[]): TBookColor | null => {
  if (!node) return null;
  const { rgb, theme: themeAt, indexed, tint } = node.attrs;
  const hex = rgb ? rgb.slice(-6).toLowerCase() : themeAt !== undefined ? theme[Number(themeAt)] : INDEXED[Number(indexed)];
  return hex && /^[0-9a-f]{6}$/.test(hex) ? { rgb: tinted(hex, Number(tint) || 0) } : null;
};

export const readStyles = (styles: TXmlNode | undefined, theme: string[]): (TBookStyle | null)[] => {
  const root = child(styles, "styleSheet");
  const list = (name: string) => child(root, name)?.children ?? [];

  const color = (node: TXmlNode | undefined) => colorOf(node, theme);

  const patterns: Record<number, string> = { ...BUILT_IN };
  for (const { attrs } of list("numFmts")) patterns[Number(attrs.numFmtId)] = attrs.formatCode;

  const fonts = list("fonts").map((font): TBookStyle => {
    const style: TBookStyle = {};
    const size = Number(child(font, "sz")?.attrs.val);
    const name = child(font, "name")?.attrs.val;
    const ink = color(child(font, "color"));
    if (size) style.fs = size;
    if (name && name !== DEFAULT_FONT_NAME) style.ff = name;
    if (ink) style.cl = ink;
    if (isOn(child(font, "b"))) style.bl = 1;
    if (isOn(child(font, "i"))) style.it = 1;
    if (isOn(child(font, "u"))) style.ul = { s: 1 };
    if (isOn(child(font, "strike"))) style.st = { s: 1 };
    return style;
  });
  const fills = list("fills").map((fill) => {
    const pattern = child(fill, "patternFill");
    return pattern?.attrs.patternType === "solid" ? color(child(pattern, "fgColor")) : null;
  });
  const borders = list("borders").map((border) => {
    const sides: NonNullable<TBookStyle["bd"]> = {};
    for (const [key, name] of SIDES) {
      const side = child(border, name);
      const line = LINES.indexOf(side?.attrs.style ?? "none");
      if (line > 0) sides[key] = { s: line, cl: color(child(side, "color")) ?? { rgb: "#000000" } };
    }
    return Object.keys(sides).length ? sides : null;
  });

  return childrenOf(child(root, "cellXfs"), "xf").map((xf) => {
    const { fontId, fillId, borderId, numFmtId } = xf.attrs;
    const style: TBookStyle = { ...fonts[Number(fontId)] };
    const fill = fills[Number(fillId)];
    const border = borders[Number(borderId)];
    const pattern = patterns[Number(numFmtId)];
    if (fill) style.bg = fill;
    if (border) style.bd = border;
    if (pattern && pattern !== "General") style.n = { pattern };
    const alignment = child(xf, "alignment")?.attrs;
    const [ht, vt] = [HORIZONTAL.indexOf(alignment?.horizontal ?? ""), VERTICAL.indexOf(alignment?.vertical ?? "")];
    if (ht > 0) style.ht = ht;
    if (vt > 0) style.vt = vt;
    if (["1", "true"].includes(alignment?.wrapText ?? "")) style.tb = WRAP;
    return Object.keys(style).length ? style : null;
  });
};

export const colorXml = (tag: string, color: TBookColor | null | undefined): string => {
  const parts = /^#?([0-9a-f]{6})$/i.exec(color?.rgb ?? "")?.[1] ?? rgbToHex(color?.rgb);
  return parts ? `<${tag} rgb="FF${parts.toUpperCase()}"/>` : "";
};

const rgbToHex = (value: string | null | undefined): string | null => {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value ?? "");
  if (short) return short.slice(1).map((one) => one + one).join("");
  const numbers = /^rgba?\(([^)]+)\)$/i.exec(value ?? "")?.[1].split(",").slice(0, 3).map(Number);
  return numbers?.length === 3 && numbers.every((n) => n >= 0 && n <= 255)
    ? numbers.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")
    : null;
};

/** 파일에 적는 글꼴 이름(한국어 엑셀의 기본 글꼴) */
/** 글꼴을 정하지 않은 칸의 글꼴. 파일에는 이 이름으로 적고, 읽을 때는 다시 정하지 않은 것으로 읽는다(기기에 없는 이름을 엔진에 주면 명조로 그린다). */
export const DEFAULT_FONT_NAME = "맑은 고딕";
const DEFAULT_FONT = `<font><sz val="11"/><name val="${DEFAULT_FONT_NAME}"/><family val="3"/></font>`;

/** 글꼴 고르기에 내놓는 이름 */
export const SHEET_FONTS = [DEFAULT_FONT_NAME, "굴림", "돋움", "바탕", "궁서", "Arial", "Times New Roman", "Courier New"];

/** 조건부 서식이 쓰는 덧입힐 모양(dxf). partial은 여기서 읽지 않는 것(테두리·표시 형식)이 함께 있는가 */
export const readExtraStyles = (styles: TXmlNode | undefined, theme: string[]): { style: TConditionStyle; partial: boolean }[] =>
  (child(child(styles, "styleSheet"), "dxfs")?.children ?? []).map((dxf) => {
    const [style, font] = [{} as TConditionStyle, child(dxf, "font")];
    const pattern = child(child(dxf, "fill"), "patternFill");
    const [ink, back] = [colorOf(child(font, "color"), theme), colorOf(child(pattern, "bgColor"), theme)];
    if (isOn(child(font, "b"))) style.bl = 1;
    if (isOn(child(font, "i"))) style.it = 1;
    if (isOn(child(font, "u"))) style.ul = { s: 1 };
    if (isOn(child(font, "strike"))) style.st = { s: 1 };
    if (ink) style.cl = ink;
    if (back) style.bg = back;
    return { style, partial: dxf.children.some(({ name, children }) => (name === "border" && children.some(({ attrs }) => attrs.style)) || name === "numFmt") };
  });

/** 쓰인 서식을 모아 번호를 매긴다. id()로 번호를 받고 마지막에 xml()로 적는다. */
export const styleTable = () => {
  const table = (first: string[]) => {
    const rows = first.slice();
    const at = new Map(rows.map((row, i) => [row, i]));
    return {
      rows,
      id: (row: string) => {
        const known = at.get(row);
        if (known !== undefined) return known;
        at.set(row, rows.length);
        return rows.push(row) - 1;
      },
    };
  };
  const fonts = table([DEFAULT_FONT]);
  const fills = table(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']);
  const borders = table(["<border><left/><right/><top/><bottom/><diagonal/></border>"]);
  const formats = table([]);
  const extras = table([]);
  const cells = table(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']);

  const fontId = (style: TBookStyle) =>
    fonts.id(
      `<font>${style.bl ? "<b/>" : ""}${style.it ? "<i/>" : ""}${style.st?.s ? "<strike/>" : ""}${style.ul?.s ? "<u/>" : ""}` +
        `<sz val="${style.fs || 11}"/>${colorXml("color", style.cl)}<name val="${xmlText(style.ff || DEFAULT_FONT_NAME)}"/>` +
        `${style.ff ? "" : '<family val="3"/>'}</font>`
    );
  const fillId = (style: TBookStyle) => {
    const color = colorXml("fgColor", style.bg);
    return color ? fills.id(`<fill><patternFill patternType="solid">${color}<bgColor indexed="64"/></patternFill></fill>`) : 0;
  };
  const side = (name: string, line: TBookLine | null | undefined) =>
    line?.s && LINES[line.s] ? `<${name} style="${LINES[line.s]}">${colorXml("color", line.cl) || '<color auto="1"/>'}</${name}>` : `<${name}/>`;
  const borderId = (style: TBookStyle) =>
    borders.id(`<border>${SIDES.map(([key, name]) => side(name, style.bd?.[key])).join("")}<diagonal/></border>`);
  const formatId = (style: TBookStyle) => {
    const pattern = style.n?.pattern;
    if (!pattern || pattern === "General") return 0;
    const builtIn = Object.keys(BUILT_IN).find((id) => BUILT_IN[Number(id)] === pattern && ![14, 22].includes(Number(id)));
    return builtIn ? Number(builtIn) : FIRST_CUSTOM + formats.id(xmlText(pattern));
  };

  return {
    id: (style: TBookStyle | null): number => {
      if (!style) return 0;
      const align = [
        style.ht && HORIZONTAL[style.ht] ? ` horizontal="${HORIZONTAL[style.ht]}"` : "",
        style.vt && VERTICAL[style.vt] ? ` vertical="${VERTICAL[style.vt]}"` : "",
        style.tb === WRAP ? ' wrapText="1"' : "",
      ].join("");
      return cells.id(
        `<xf numFmtId="${formatId(style)}" fontId="${fontId(style)}" fillId="${fillId(style)}" borderId="${borderId(style)}" xfId="0"` +
          ` applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${align ? ` applyAlignment="1"><alignment${align}/></xf>` : "/>"}`
      );
    },
    /** 덧입힐 모양의 번호. 바탕색은 여기서만 bgColor에 적는다(엑셀이 그렇게 읽는다) */
    extraId: ({ bl, it, ul, st, cl, bg }: TConditionStyle): number => {
      const font = `${bl ? "<b/>" : ""}${it ? "<i/>" : ""}${st?.s ? "<strike/>" : ""}${ul?.s ? "<u/>" : ""}${colorXml("color", cl)}`;
      const fill = colorXml("bgColor", bg);
      return extras.id(`<dxf>${font ? `<font>${font}</font>` : ""}${fill ? `<fill><patternFill patternType="solid">${fill}</patternFill></fill>` : ""}</dxf>`);
    },
    xml: (): string => {
      const block = (name: string, rows: string[]) => (rows.length ? `<${name} count="${rows.length}">${rows.join("")}</${name}>` : "");
      const numFmts = formats.rows.map((code, i) => `<numFmt numFmtId="${FIRST_CUSTOM + i}" formatCode="${code}"/>`);
      return (
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        block("numFmts", numFmts) +
        block("fonts", fonts.rows) +
        block("fills", fills.rows) +
        block("borders", borders.rows) +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        block("cellXfs", cells.rows) +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        block("dxfs", extras.rows) +
        "</styleSheet>"
      );
    },
  };
};
