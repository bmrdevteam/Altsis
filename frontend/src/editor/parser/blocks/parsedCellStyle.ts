import type { CSSProperties } from "react";
import { cellImageOf } from "../../functions/blockLook";
import type { StyleProps, TableBlockData } from "../../types";

/**
 * 브라우저는 인쇄할 때 바탕색을 빼므로, 양식이 스스로 정한 바탕만 그대로 찍는다.
 * 양식이 정하지 않은 머리 칸의 회색(editor.module.scss의 th)은 화면에서만 보인다.
 */
const inkOf = (own: unknown): CSSProperties => {
  const adjust = own ? "exact" : "economy";
  return { printColorAdjust: adjust, WebkitPrintColorAdjust: adjust };
};

const boxOf = (data: StyleProps | undefined): CSSProperties => ({
  fontSize: data?.fontSize,
  fontFamily: data?.fontFamily,
  fontWeight: data?.fontWeight,
  borderWidth: data?.borderWidth,
  borderColor: data?.borderColor,
  borderStyle: data?.borderStyle,
  borderRadius: data?.borderRadius,
  backgroundColor: data?.backgroundColor,
});

/** 문서에 그리는 표의 모양 */
export const parsedTableStyle = (data: StyleProps | undefined): CSSProperties => ({ ...boxOf(data), ...inkOf(data?.backgroundColor) });

/** 문서에 그리는 표 칸의 모양 */
export const parsedCellStyle = (cell: StyleProps | undefined, table?: Pick<TableBlockData, "cellsImage">): CSSProperties => {
  const image = cellImageOf(cell, table);
  return {
    ...boxOf(cell),
    backgroundImage: image ? `url(${image})` : undefined,
    backgroundSize: image ? cell?.backgroundSize || "cover" : undefined,
    backgroundPosition: image ? cell?.backgroundPosition || "center" : undefined,
    ...inkOf(cell?.backgroundColor || image),
  };
};
