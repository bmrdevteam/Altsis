/** 편집 화면과 문서가 함께 쓰는 그림의 자리와 칸 배경 그림. */
import type { CellData, ImageBlockData, TableBlockData } from "../types";

const MARGIN = { left: "0 auto 0 0", center: "0 auto", right: "0 0 0 auto" } as const;

/**
 * 너비를 줄인 그림 블록의 자리.
 * 예전 양식의 그림(placed 없음)은 정렬을 골라도 문서에서 늘 왼쪽에 나왔다. 이미 쓰는 문서가 바뀌지 않게 그 자리를 지키고,
 * 편집 화면도 같게 보인다. 새로 넣거나 정렬을 다시 고른 그림부터 정렬대로 놓는다.
 */
export const imageMargin = (data: ImageBlockData | undefined): string | undefined =>
  data?.placed ? MARGIN[data.alignment ?? "center"] : undefined;

/** 칸의 배경 그림. 칸이 따로 정하지 않았으면(undefined) 표 전체에 고른 그림이다. 칸에서 지운 것("")은 비운다. */
export const cellImageOf = (cell: Pick<CellData, "backgroundImage"> | undefined, table: Pick<TableBlockData, "cellsImage"> | undefined): string | undefined =>
  (cell?.backgroundImage ?? table?.cellsImage) || undefined;
