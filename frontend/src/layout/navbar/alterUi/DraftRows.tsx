import i18n from "i18n";
import { useState } from "react";
import AnswerIcon from "./answerIcons";
import { copyAnswer } from "./answerExport";
import DraftRichBody from "./DraftRichBody";
import { plainDraftText } from "./draftPreview";
import card from "./ToneCard.module.scss";
import style from "./DraftRows.module.scss";

/** 초안 카드 안의 한 줄: 학생 한 명의 글, 또는 칸 하나의 글 */
export type TDraftRow = { id: string; name: string; text: string; rich?: boolean };

const FIRST = 3;

const Row = ({ row }: { row: TDraftRow }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const plain = row.rich ? plainDraftText(row.text) : row.text;
  const copy = async () => {
    if (!(await copyAnswer(null, plain, { rendered: false }))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <li className={style.item} data-open={open || undefined}>
      <button type="button" className={`${card.row} ${style.main}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={style.name}>{row.name}</span>
        {open && row.rich ? null : <span className={`${card.value} ${open ? "" : style.clamp}`}>{plain}</span>}
      </button>
      {open && row.rich ? (
        <div className={style.rich}>
          <DraftRichBody content={row.text} />
        </div>
      ) : null}
      <button type="button" className={`${card.round} ${style.copy}`} aria-label={i18n.t(copied ? "alter:ui.copied" : "alter:draft.copyNamed", { name: row.name })} onClick={() => void copy()}>
        <AnswerIcon name={copied ? "check" : "copy"} size={18} />
      </button>
    </li>
  );
};

/**
 * 결과 카드의 안쪽: 셋만 두 줄씩 보이고, 누른 줄은 그 자리에서 다 펼쳐진다. 줄마다 그 글만 복사할 수 있다.
 * 예전에는 표를 0.82배로 줄여 잘라 보여 줘서, 글을 읽으려면 전체 화면을 열어야 했다.
 */
const DraftRows = ({ rows, moreLabel }: { rows: TDraftRow[]; moreLabel: (n: number) => string }) => {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST);
  const rest = rows.length - shown.length;
  return (
    <div className={card.rows}>
      <ul className={style.list}>
        {shown.map((row) => (
          <Row key={row.id} row={row} />
        ))}
      </ul>
      {rest > 0 ? (
        <button type="button" className={`${card.row} ${style.more}`} onClick={() => setAll(true)}>
          {moreLabel(rest)}
          <AnswerIcon name="down" size={18} />
        </button>
      ) : null}
    </div>
  );
};

export default DraftRows;
