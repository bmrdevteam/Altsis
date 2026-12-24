import i18n from "i18n";
import type { Editor } from "@tiptap/react";
import { getExternalEditReview } from "./extensions/externalEditReview";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import style from "./editorTools.module.scss";

type Props = { editor: Editor };

/**
 * Alter가 문서를 바꾼 직후 편집 면 위에 뜨는 줄. 바뀐 곳 수를 보이고 되돌리거나 받아들인다.
 * 상태는 편집기 플러그인(extensions/externalEditReview.ts)이 갖는다.
 */
const ReviewBar = ({ editor }: Props) => {
  useEditorChromeTick(editor);
  const review = getExternalEditReview(editor);
  if (!review) return null;

  return (
    <div className={style.reviewBar} role="status">
      <span className={style.reviewLabel}>
        {i18n.t(review.hunks.length === 1 ? "editor:review.summaryOne" : "editor:review.summaryMany", { label: review.label, n: review.hunks.length })}
      </span>
      <span className={style.footerSpacer} />
      <button
        type="button"
        className={style.toolBtn}
        onClick={() => editor.chain().revertExternalEdit().focus().run()}
      >
        {i18n.t("editor:review.revert")}
      </button>
      <button
        type="button"
        className={`${style.toolBtn} ${style.toolBtnPrimary}`}
        onClick={() => editor.chain().acceptExternalEdit().focus().run()}
      >
        {i18n.t("editor:c.confirm")}
      </button>
    </div>
  );
};

export default ReviewBar;
