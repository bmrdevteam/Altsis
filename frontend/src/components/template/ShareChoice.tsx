/**
 * @file 저장할 때의 나눔 고르기(#2801): 나만 · 우리 학교 · 공개 요청.
 * 「템플릿으로 저장」 창과 「꾸러미 만들기」 창이 함께 쓴다.
 */
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { TEMPLATE_SHARES, TTemplateShare } from "types/template";
import style from "./template.module.scss";

type Props = {
  value: TTemplateShare;
  onChange: (share: TTemplateShare) => void;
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
        {TEMPLATE_SHARES.map((one) => (
          <button
            key={one}
            type="button"
            role="radio"
            aria-checked={value === one}
            className={`${style.scopeBtn} ${value === one ? style.scopeBtnOn : ""}`}
            onClick={() => onChange(one)}
          >
            {one === "request"
              ? t("template.request")
              : t(`template.scope.${one}`)}
          </button>
        ))}
      </div>
    </>
  );
};

export default ShareChoice;
