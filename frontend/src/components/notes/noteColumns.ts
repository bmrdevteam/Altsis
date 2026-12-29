/** 메모 벽의 자리. 높이가 저마다 다른 메모지를 지금 가장 짧은 열에 차례로 붙인다: 앞의 것이 위에 온다. */
import { TNote } from "types/note";

const GAP = 12;
const CARD_MIN = 240;
const COLUMNS_MAX = 6;
/** 이보다 좁으면(휴대폰) 메모지를 작게 해 두 열로 둔다 */
export const WALL_NARROW = 520;

export const columnsIn = (width: number): number =>
  width <= WALL_NARROW ? 2 : Math.min(COLUMNS_MAX, Math.floor((width + GAP) / (CARD_MIN + GAP)));

/** 글이 보이는 줄 수(notes.module.scss의 line-clamp와 같다) */
const LINES_MAX = 8;
const LETTERS_PER_LINE = 20;

/** 어림한 높이(글 한 줄이 1). 열을 고를 때만 쓰므로 조금 틀려도 된다. 재지 않아서 그림이 늦게 와도 자리가 바뀌지 않는다. */
const heightOf = ({ text, files }: TNote): number => {
  const lines = text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / LETTERS_PER_LINE)), 0);
  const attached = files.reduce((sum, { thumb }) => sum + (thumb ? 7 : 2), 0);
  return 3 + Math.min(LINES_MAX, lines) + attached;
};

export const inColumns = (notes: TNote[], count: number): TNote[][] => {
  const columns = Array.from({ length: count }, () => ({ height: 0, notes: [] as TNote[] }));
  notes.forEach((note) => {
    const shortest = columns.reduce((best, column) => (column.height < best.height ? column : best));
    shortest.notes.push(note);
    shortest.height += heightOf(note);
  });
  return columns.map((column) => column.notes);
};
