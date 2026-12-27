/** 시트의 「스타일」 판. 고르면 모든 시트의 칸 모양을 갈아입힌다. 판을 열 때만 읽는다. */
import { useMemo } from "react";
import type { TBook } from "components/sheetBook/book";
import type { TRestyledSheet } from "components/sheetBook/sheetRestyle";
import SheetView from "components/sheetBook/SheetView";
import LookPanel from "./LookPanel";
import { LOOK_IDS, LOOKS, TLookId } from "./looks";
import { dressBook, dressedCells } from "./render/sheetDress";
import style from "./lookPanel.module.scss";

type Props = {
  worn: TLookId;
  /** 판을 열 때의 책. 보고 있는 시트 하나만 그린다 */
  book: TBook;
  onTry: (id: TLookId | null, dress: ((book: TBook) => TBook) | null) => void;
  onPick: (dress: (book: TBook) => TRestyledSheet[]) => void;
  onClose: () => void;
};

/** 작은 그림에는 시트 위쪽만 그린다 */
const TOP_ROWS = 16;
const topOf = (book: TBook): TBook => {
  const sheets = book.sheetOrder.map((id) => {
    const { cellData, mergeData, ...sheet } = book.sheets[id];
    const rows = Object.entries(cellData).filter(([row]) => Number(row) < TOP_ROWS);
    return {
      ...sheet,
      cellData: Object.fromEntries(rows),
      mergeData: mergeData.filter(({ endRow }) => endRow < TOP_ROWS),
    };
  });
  return {
    ...book,
    sheets: Object.fromEntries(sheets.map((sheet) => [sheet.id, sheet])),
  };
};
const quiet = (node: HTMLElement | null) => node?.setAttribute("inert", "");

const SheetLookPanel = ({ worn, book, onTry, onPick, onClose }: Props) => {
  // 고른 뒤에도 그림은 그대로 둔다(판을 연 때의 스타일에서 갈아입힌 것)
  const thumbs = useMemo(() => {
    const top = topOf(book);
    return Object.fromEntries(LOOK_IDS.map((id) => [id, id === worn ? top : dressBook(top, LOOKS[worn], LOOKS[id])]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book]);
  return (
    <LookPanel
      ids={LOOK_IDS}
      worn={worn}
      thumb={(id) => (
        <span className={`${style.thumb} ${style.grid}`} aria-hidden ref={quiet}>
          <SheetView book={thumbs[id]} className={style.sheetTop} />
        </span>
      )}
      onTry={(id) => onTry(id, id && ((now) => dressBook(now, LOOKS[worn], LOOKS[id])))}
      onPick={(id) => onPick((now) => dressedCells(now, LOOKS[worn], LOOKS[id]))}
      onClose={onClose}
    />
  );
};

export default SheetLookPanel;
