/** 보드와 양식 세트의 사본: 담긴 것을 열어 고치거나 뺀다. */
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import base from "components/template/template.module.scss";
import { groupsOf, TCopyDraft, TCopyPart, withPart } from "./copyDraft";
import style from "./copy.module.scss";

type Props = { draft: TCopyDraft; onChange: (draft: TCopyDraft) => void; onOpen: (part: TCopyPart) => void };

const CopyParts = ({ draft, onChange, onOpen }: Props) => {
  const { t } = useTranslation("common");
  const groups = groupsOf(draft);
  return (
    <div className={style.scroll}>
      <div className={style.parts}>
        {groups.length === 0 && <p className={base.empty}>{t("template.copy.empty")}</p>}
        {groups.map(({ key, label, parts }) => (
          <section key={key}>
            <h3>{label}</h3>
            <ul>
              {parts.map((part) => (
                <li key={`${part.list}${part.at}`}>
                  <span>{part.name}</span>
                  {part.kind && (
                    <button type="button" className={base.textBtn} aria-label={`${part.name} ${t("template.edit")}`} onClick={() => onOpen(part)}>
                      {t("template.edit")}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`${base.textBtn} ${base.dangerBtn} ${base.iconBtn}`}
                    aria-label={`${part.name} ${t("template.copy.takeOut")}`}
                    title={t("template.copy.takeOut")}
                    onClick={() => onChange(withPart(draft, part, null))}
                  >
                    <Svg type="trash" width="20px" height="20px" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};

export default CopyParts;
