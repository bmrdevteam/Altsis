import { type RefObject, useState } from "react";
import AnswerIcon from "./answerIcons";
import { answerShape } from "./answerExport";
import useAnswerActions from "./useAnswerActions";
import {
  hasActiveEditor,
  insertIntoActiveEditor,
} from "components/markdown/extensions/selectionShare";
import style from "./AnswerActions.module.scss";

type Props = {
  /** 화면에 보인 답 글(정리한 마크다운). 파일은 이 글로 만든다. */
  content: string;
  /** 그려진 답 본문. 서식 복사와 PDF 인쇄에 쓴다. */
  bodyRef: RefObject<HTMLElement>;
  /** 앱처럼 도는 답은 문서로 내려받을 글이 아니라 복사만 둔다. */
  copyOnly?: boolean;
};

/**
 * 전체 보기 시트 맨 아래의 복사·Word·엑셀·PDF 줄. 무엇을 보일지는 답 글의 모양(answerShape)으로 정한다.
 * 대화 속 답에는 이 줄을 늘 두지 않는다(길게 누르기 메뉴, AlterAssistantBody).
 */
export const AnswerActions = ({ content, bodyRef, copyOnly }: Props) => {
  const { notice, busy, copy, download, print } = useAnswerActions(content, bodyRef);
  const [inserted, setInserted] = useState(false);
  if (!content.trim()) return null;
  const shape = answerShape(content);
  const copied = notice?.tone === "done" && notice.text === "복사했어요";
  // 글 에디터가 열려 있으면 답을 고른 자리(없으면 커서 자리)에 바로 넣을 수 있다.
  const canInsert = !copyOnly && hasActiveEditor();

  return (
    <div className={style.bar}>
      <div className={style.barRow} role="group" aria-label="답 복사·내려받기">
        <button type="button" className={`${style.barBtn} ${style.barPrimary}`} onClick={() => void copy()} title="답을 서식 그대로 복사">
          <AnswerIcon name={copied ? "check" : "copy"} />
          {copied ? "복사했어요" : "복사"}
        </button>
        {canInsert ? (
          <button
            type="button"
            className={style.barBtn}
            onClick={() => setInserted(insertIntoActiveEditor(content))}
            title="에디터의 고른 자리에 넣기(고른 것이 없으면 커서 자리)"
          >
            <AnswerIcon name={inserted ? "check" : "file"} />
            {inserted ? "넣었어요" : "넣기"}
          </button>
        ) : null}
        {!copyOnly && shape.isDocument ? (
          <button type="button" className={style.barBtn} disabled={!!busy} onClick={() => void download("docx")} title="Word 문서(.docx)로 받기">
            <AnswerIcon name="file" />
            {busy === "docx" ? "만드는 중…" : "Word"}
          </button>
        ) : null}
        {!copyOnly && shape.hasTable ? (
          <button type="button" className={style.barBtn} disabled={!!busy} onClick={() => void download("xlsx")} title="표를 엑셀(.xlsx)로 받기">
            <AnswerIcon name="grid" />
            {busy === "xlsx" ? "만드는 중…" : "엑셀"}
          </button>
        ) : null}
        {!copyOnly && shape.isDocument ? (
          <button type="button" className={style.barBtn} onClick={print} title="인쇄 창에서 「PDF로 저장」을 고르세요">
            <AnswerIcon name="print" />
            PDF
          </button>
        ) : null}
      </div>
      {notice?.tone === "error" ? (
        <div className={style.error} role="alert">
          {notice.text}
        </div>
      ) : null}
    </div>
  );
};

export default AnswerActions;
