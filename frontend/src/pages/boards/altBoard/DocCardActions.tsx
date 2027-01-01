/**
 * @file 문서 목록(카드 보기)의 한 줄 끝 단추들: 수정 · 마크다운으로 내려받기 · 복제 · 템플릿으로 저장(#2822) · 삭제(초안) 또는 비공개로.
 * 고칠 수 있는 문서에만 보인다. AltDocsView가 커져 단추 줄을 따로 뗐다 — 하는 일은 부르는 쪽이 준다.
 */
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { TPost } from "types/post";
import { downloadLabel } from "../postMode/useSourceDownload";
import style from "./altBoard.module.scss";

type Props = {
  post: Pick<TPost, "isDraft" | "docSource">;
  /** 지우거나 비공개로 바꾸는 중이면 그 단추를 누를 수 없다 */
  busy: boolean;
  onEdit: () => void;
  onDownload: () => void;
  onDuplicate: () => void;
  onSaveTemplate: () => void;
  onDelete: () => void;
  onUnpublish: () => void;
};

const DocCardActions = ({
  post,
  busy,
  onEdit,
  onDownload,
  onDuplicate,
  onSaveTemplate,
  onDelete,
  onUnpublish,
}: Props) => {
  const { t } = useTranslation("boards");
  /** 카드를 누르면 문서가 열린다. 단추는 그 누름을 카드로 올리지 않는다 */
  const button = (
    title: string,
    icon: string,
    run: () => void,
    extra: { danger?: boolean; disabled?: boolean } = {},
  ) => (
    <button
      type="button"
      className={`${style.formCardIconBtn} ${extra.danger ? style.formCardIconBtnDanger : ""}`}
      title={title}
      aria-label={title}
      disabled={extra.disabled}
      onClick={(e) => {
        e.stopPropagation();
        run();
      }}
    >
      <Svg type={icon as any} width="20px" height="20px" />
    </button>
  );
  return (
    <div className={style.formCardRight}>
      {button(t("docs.edit"), "write", onEdit)}
      {button(t(`docs.${downloadLabel(post.docSource?.mode)}`), "download", onDownload)}
      {button(t("activity.duplicate"), "copy", onDuplicate)}
      {button(t("activity.saveAsTemplate"), "article", onSaveTemplate)}
      {post.isDraft
        ? button(t("activity.delete"), "trash", onDelete, {
            danger: true,
            disabled: busy,
          })
        : button(t("activity.unpublish"), "archive", onUnpublish, {
            disabled: busy,
          })}
    </div>
  );
};

export default DocCardActions;
