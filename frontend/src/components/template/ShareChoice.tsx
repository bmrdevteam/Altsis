/**
 * @file 공유 범위 고르기(#2801, #2818): 나만 · 아카데미 · 전체. 누구나 「전체」를 바로 고른다(요청·승인이 없다).
 * 「템플릿으로 저장」·「꾸러미 만들기」·「템플릿 수정」 창이 함께 쓴다.
 */
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { TEMPLATE_SCOPES, TTemplateScope } from "types/template";
import style from "./template.module.scss";

type Props = {
  value: TTemplateScope;
  onChange: (scope: TTemplateScope) => void;
};

const ShareChoice = ({ value, onChange }: Props) => {
  const { t } = useTranslation("common");
  const labelId = useId();
  return (
    <>
      <div className={style.fieldLabel} id={labelId}>
        {t("template.share")}
      </div>
      <div
        className={style.scopeGroup}
        role="radiogroup"
        aria-labelledby={labelId}
      >
        {TEMPLATE_SCOPES.map((one) => (
          <button
            key={one}
            type="button"
            role="radio"
            aria-checked={value === one}
            className={`${style.scopeBtn} ${value === one ? style.scopeBtnOn : ""}`}
            onClick={() => onChange(one)}
          >
            {t(`template.scope.${one}`)}
          </button>
        ))}
      </div>
    </>
  );
};

export default ShareChoice;
