import { useTranslation } from "react-i18next";
import draftAgo from "components/markdown/draftAgo";
import type { TModeDraft } from "./useModeDraft";
import style from "./editorModes.module.scss";

type Props = { draft: TModeDraft; onRestore: () => void; onDrop: () => void };

/** 저장하지 못한 것이 이 기기에 남아 있을 때 */
const ModeDraftBanner = ({ draft, onRestore, onDrop }: Props) => {
  const { t } = useTranslation("editor");
  return (
    <div className={style.draft} role="status">
      <span>
        <b>{t(`mode.${draft.mode}`)}</b> {t("md.draftBanner", { ago: draftAgo(draft.savedAt) })}
      </span>
      <button type="button" className={style.restore} onClick={onRestore}>
        {t("md.restore")}
      </button>
      <button type="button" onClick={onDrop}>
        {t("c.delete")}
      </button>
    </div>
  );
};

export default ModeDraftBanner;
