import { useTranslation } from "react-i18next";
import draftAgo from "components/markdown/draftAgo";
import type { TSourceDraft } from "./useSourceDraft";
import style from "./postMode.module.scss";

type Props = { draft: TSourceDraft; onRestore: () => void; onDrop: () => void };

/** 저장하지 못한 시트·발표·홈페이지가 이 기기에 남아 있을 때 */
const SourceDraftBanner = ({ draft, onRestore, onDrop }: Props) => {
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

export default SourceDraftBanner;
