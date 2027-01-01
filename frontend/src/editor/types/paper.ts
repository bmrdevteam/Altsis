/** 글도 자료도 없이 종이의 모양만 정하는 블록 */
export interface DividerBlockData {
  width?: number;
  /** 굵기(px)와 색. 없으면 옅은 1px 선 */
  thickness?: number;
  color?: string;
}

/** 종이 테두리: 문서를 한 장으로 채우고 블록을 위아래로 고르게 놓는다. 양식에 하나만 듣는다. */
export interface FrameBlockData {
  line?: "double" | "solid" | "none";
  color?: string;
}
