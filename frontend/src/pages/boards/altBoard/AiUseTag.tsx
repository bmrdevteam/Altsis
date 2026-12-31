import { useTranslation } from "react-i18next";
import { TAiUse } from "types/altForm";
import style from "./aiUse.module.scss";

/** 활동 목록과 작성 화면의 「AI 허용·일부·불허」. 정하지 않은 활동에는 없다. */
export const AiUseTag = ({ use }: { use?: TAiUse | null }) => {
  const { t } = useTranslation("forms");
  return use ? <span className={`${style.tag} ${style[use.level]}`}>{t(`aiUse.tag.${use.level}`)}</span> : null;
};

/** 작성 화면의 제목 카드: 이름표와, 「일부」면 써도 되는 곳과 스스로 해야 하는 곳 */
const AiUseNote = ({ use }: { use?: TAiUse | null }) => {
  const { t } = useTranslation("forms");
  if (!use) return null;
  const part = use.level === "part";
  return (
    <div className={style.note}>
      <AiUseTag use={use} />
      {part && !!use.can?.length && <p>{t("aiUse.canLine", { places: use.can.map((one) => t(`aiUse.place.${one}`)).join(", ") })}</p>}
      {part && use.own && <p>{t("aiUse.ownLine", { text: use.own })}</p>}
    </div>
  );
};

export default AiUseNote;
