/** 템플릿의 이름 · 설명 · 분류를 적는 칸. 「템플릿 수정」 창과 사본을 올리는 창이 함께 쓴다. */
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { TEMPLATE_CATEGORIES, TTemplateCategory, TTemplateKind } from "types/template";
import style from "./template.module.scss";

/** 서버가 받는 길이(controllers/templateEdit.js) */
const TITLE_MAX = 120;
const DESCRIPTION_MAX = 1000;

export type TTemplateFields = { title: string; description: string; category: TTemplateCategory };
/** 분류는 보드 활동만 갖는다 */
export const hasCategory = (kind: TTemplateKind) => kind === "boardActivity";

type Props = { kind: TTemplateKind; value: TTemplateFields; onChange: (value: TTemplateFields) => void };

const TemplateFields = ({ kind, value, onChange }: Props) => {
  const { t } = useTranslation("common");
  const id = useId();
  const set = (next: Partial<TTemplateFields>) => onChange({ ...value, ...next });
  return (
    <>
      <label className={style.fieldLabel} htmlFor={`${id}t`}>
        {t("template.name")}
      </label>
      <input id={`${id}t`} className={style.search} value={value.title} maxLength={TITLE_MAX} autoFocus onChange={(e) => set({ title: e.target.value })} />
      <label className={style.fieldLabel} htmlFor={`${id}d`}>
        {t("template.description")}
      </label>
      <textarea
        id={`${id}d`}
        className={`${style.search} ${style.textArea}`}
        value={value.description}
        maxLength={DESCRIPTION_MAX}
        rows={2}
        onChange={(e) => set({ description: e.target.value })}
      />
      {hasCategory(kind) && (
        <>
          <label className={style.fieldLabel} htmlFor={`${id}c`}>
            {t("template.categoryLabel")}
          </label>
          <select id={`${id}c`} className={style.search} value={value.category} onChange={(e) => set({ category: e.target.value as TTemplateCategory })}>
            {TEMPLATE_CATEGORIES.map((one) => (
              <option key={one} value={one}>
                {t(`template.category.${one}`)}
              </option>
            ))}
          </select>
        </>
      )}
    </>
  );
};

export default TemplateFields;
