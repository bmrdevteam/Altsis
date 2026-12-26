import { useTranslation } from "react-i18next";
import { DocumentView } from "components/markdown";
import { isSourceMode } from "components/editorModes/editorModes";
import SourceFile from "components/editorModes/SourceFile";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import type { TEditorAnswer } from "./useEditorAnswers";
import useFormFileText from "./useFormFileText";
import style from "./editorField.module.scss";

/** 에디터 칸에 낸 답을 읽는 칸. 응답 보기·기록·결재가 함께 쓴다. */
const EditorAnswerView = ({ answer }: { answer: TEditorAnswer }) => {
  const { t } = useTranslation("editor");
  const { RFormFile } = useSourceFileAPI();
  const document = useFormFileText(answer.editor === "document" ? answer.key : undefined);
  if (isSourceMode(answer.editor)) {
    const isSite = answer.editor === "site";
    return (
      <div className={style.answer}>
        <div className={isSite ? style.screenOnly : undefined}>
          <SourceFile mode={answer.editor} source={answer.key} load={() => RFormFile(answer.key)} />
        </div>
        {isSite && (
          <div className={style.printText}>
            <DocumentView content={answer.text ?? ""} />
          </div>
        )}
      </div>
    );
  }
  if (document.text !== null) {
    return (
      <div className={style.answer}>
        <DocumentView content={document.text} />
      </div>
    );
  }
  return (
    <div className={style.notice} role={document.failed ? "alert" : undefined}>
      {t(document.failed ? "sheet.downloadFailed" : "mode.opening")}
    </div>
  );
};

export default EditorAnswerView;
