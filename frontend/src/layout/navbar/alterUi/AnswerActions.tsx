import i18n from "i18n";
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
  const copied = notice?.tone === "done" && notice.text === i18n.t("alter:ui.copied");
  // 글 에디터가 열려 있으면 답을 고른 자리(없으면 커서 자리)에 바로 넣을 수 있다.
  const canInsert = !copyOnly && hasActiveEditor();

  return (
    <div className={style.bar}>
      <div className={style.barRow} role="group" aria-label={i18n.t("alter:answer.barAria")}>
        <button type="button" className={`${style.barBtn} ${style.barPrimary}`} onClick={() => void copy()} title={i18n.t("alter:answer.copyFormatted")}>
          <AnswerIcon name={copied ? "check" : "copy"} />
          {copied ? i18n.t("alter:ui.copied") : i18n.t("alter:ui.copy")}
        </button>
        {canInsert ? (
          <button
            type="button"
            className={style.barBtn}
            onClick={() => setInserted(insertIntoActiveEditor(content))}
            title={i18n.t("alter:answer.insertTitle")}
          >
            <AnswerIcon name={inserted ? "check" : "file"} />
            {inserted ? i18n.t("alter:answer.inserted") : i18n.t("alter:answer.insert")}
          </button>
        ) : null}
        {!copyOnly && shape.isDocument ? (
          <button type="button" className={style.barBtn} disabled={!!busy} onClick={() => void download("docx")} title={i18n.t("alter:answer.docxTitle")}>
            <AnswerIcon name="file" />
            {busy === "docx" ? i18n.t("alter:answer.making") : "Word"}
          </button>
        ) : null}
        {!copyOnly && shape.hasTable ? (
          <button type="button" className={style.barBtn} disabled={!!busy} onClick={() => void download("xlsx")} title={i18n.t("alter:answer.xlsxTitle")}>
            <AnswerIcon name="grid" />
            {busy === "xlsx" ? i18n.t("alter:answer.making") : i18n.t("alter:answer.excel")}
          </button>
        ) : null}
        {!copyOnly && shape.isDocument ? (
          <button type="button" className={style.barBtn} onClick={print} title={i18n.t("alter:answer.printTitle")}>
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
