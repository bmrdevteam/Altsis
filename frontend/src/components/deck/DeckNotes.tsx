import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DeckController } from "./deckBundle";
import style from "./deckDialogs.module.scss";

/** 치던 메모를 발표에 넣는다 */
export type TNotesHandle = { settle: () => void };
type Props = { deck: DeckController; page: number };

/** 쪽마다 적어 두는 발표자 메모. 칸을 떠날 때 한 번에 넣어 되돌리기가 글자마다 쌓이지 않는다. */
const DeckNotes = forwardRef<TNotesHandle, Props>(({ deck, page }, ref) => {
  const { t } = useTranslation("editor");
  /** 치고 있는 메모와 그 쪽 */
  const typing = useRef<{ page: number; text: string } | null>(null);
  const [, redraw] = useState(0);
  const settle = () => {
    const typed = typing.current;
    typing.current = null;
    if (typed) deck.setNotes(typed.text, typed.page);
  };
  useImperativeHandle(ref, () => ({ settle }));
  // 다른 쪽으로 가거나 칸을 닫으면 앞 쪽의 메모를 마친다
  useLayoutEffect(() => settle, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <textarea
      className={style.notes}
      aria-label={t("slides.notes")}
      placeholder={t("slides.notes")}
      value={typing.current?.page === page ? typing.current.text : deck.notes(page)}
      onChange={(event) => {
        typing.current = { page, text: event.target.value };
        redraw((n) => n + 1);
      }}
      onBlur={settle}
    />
  );
});
DeckNotes.displayName = "DeckNotes";

export default DeckNotes;
