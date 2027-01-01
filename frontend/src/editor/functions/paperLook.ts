/** 편집 화면과 문서가 함께 쓰는 종이의 모양: 종이 테두리, 구분선. */
import type { CSSProperties } from "react";
import type { DividerBlockData, EditorBlock, FrameBlockData } from "../types";

export const FRAME_COLOR = "#26304f";
const FRAME_WIDTH = { double: 4, solid: 2, none: 0 } as const;

/** 종이 테두리 블록이 있으면 그 모양, 없으면 undefined. 둘이면 앞의 것 */
export const frameStyle = (blocks: unknown): CSSProperties | undefined => {
  const frame = (Array.isArray(blocks) ? blocks : []).find((block: EditorBlock) => block?.type === "frame");
  if (!frame) return undefined;
  const { line = "double", color = FRAME_COLOR } = (frame.data || {}) as FrameBlockData;
  return { borderStyle: line, borderWidth: FRAME_WIDTH[line] ?? FRAME_WIDTH.double, borderColor: color };
};

/** 구분선. 바탕색은 인쇄에서 빠지므로 테두리로 긋는다. */
export const dividerStyle = (data: DividerBlockData | undefined): CSSProperties => ({
  borderTopStyle: "solid",
  borderTopWidth: data?.thickness || 1,
  borderTopColor: data?.color || undefined,
});
