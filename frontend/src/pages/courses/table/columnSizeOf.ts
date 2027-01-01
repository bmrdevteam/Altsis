import { TColumnSize } from "components/columnWidths/columnWidths";
import type { TTableHeader, TTableItems } from "./MentoringTable";

/** 너비를 바꿀 수 있는 표에서, 사람이 정하지 않았을 때의 칸 너비 */
const BASE_WIDTH: Partial<Record<TTableItems, number>> = {
  input: 240,
  text: 200,
  custom: 200,
  "input-number": 96,
  select: 104,
};
const GROWING = new Set<TTableItems>(["input", "text", "custom"]);

export const columnSizeOf = (header: TTableHeader): TColumnSize => ({
  key: header.key,
  base: parseInt(header.width ?? "", 10) || BASE_WIDTH[header.type] || 72,
  grow: !header.width && GROWING.has(header.type),
  pinned: header.sticky || header.stickyEnd,
});
