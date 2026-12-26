import { ArchiveColumn, clampWidth } from "./useColumnWidths";

/** 칸 안의 여백과, 글 칸이면 바이트 수 자리 */
const ROOM: Partial<Record<ArchiveColumn["kind"], number>> = { text: 104, file: 92, select: 58 };
/** 글 열을 맞출 때의 가장 넓은 너비. 더 긴 글은 줄을 바꿔 보인다 */
const WIDEST = 520;

/** 한 글자의 대략 너비(14px 글꼴): 한글은 넓고 영문·숫자는 좁다 */
const textWidth = (text: string) => Array.from(text).reduce((sum, letter) => sum + (letter.charCodeAt(0) > 0x2e80 ? 14 : 8), 0);

/** 열을 가장 긴 글에 맞춘 너비 */
export const fitColumn = ({ text, kind }: ArchiveColumn, values: unknown[]): number => {
  const longest = values.reduce<number>(
    (most, value) => Math.max(most, ...String(value ?? "").split("\n").map(textWidth)),
    textWidth(text) + 10
  );
  return clampWidth(Math.min(WIDEST, longest + (ROOM[kind] ?? 28)));
};
