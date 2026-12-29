import i18n from "i18n";
import { useState } from "react";
import AnswerIcon from "./answerIcons";
import { copyAnswer } from "./answerExport";
import DraftRichBody from "./DraftRichBody";
import { plainDraftText } from "./draftPreview";
import card from "./ToneCard.module.scss";
import style from "./DraftRows.module.scss";

/** 초안의 한 줄: 학생 한 명의 글, 또는 칸 하나의 글 */
export type TDraftRow = { id: string; name: string; text: string; rich?: boolean };

const Row = ({ row }: { row: TDraftRow }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!(await copyAnswer(null, row.rich ? plainDraftText(row.text) : row.text, { rendered: false }))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <li className={style.item}>
      <div className={style.head}>
        <span className={style.name}>{row.name}</span>
        <button type="button" className={`${card.round} ${style.copy}`} aria-label={i18n.t(copied ? "alter:ui.copied" : "alter:draft.copyNamed", { name: row.name })} onClick={() => void copy()}>
          <AnswerIcon name={copied ? "check" : "copy"} size={18} />
        </button>
      </div>
      {row.rich ? <DraftRichBody content={row.text} /> : <p className={style.text}>{row.text}</p>}
    </li>
  );
};

/** 옆에 연 결과의 안쪽: 이름과 글이 모두 펼쳐져 있고, 줄마다 그 글만 복사할 수 있다. */
const DraftRows = ({ rows }: { rows: TDraftRow[] }) => (
  <ul className={style.list}>
    {rows.map((row) => (
      <Row key={row.id} row={row} />
    ))}
  </ul>
);

export default DraftRows;
