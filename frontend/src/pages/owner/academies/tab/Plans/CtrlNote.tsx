import i18n from "i18n";
import { intlLocale } from "i18n/format";
import type { TAcademyPlans } from "types/academies";
import { formatKrw, TOKEN_UNIT_AI_COST, TOKEN_UNIT_ALTS, TOKEN_UNIT_PRICE } from "./planPricing";
import style from "./CtrlNote.module.scss";

type Props = {
  plans: TAcademyPlans;
  usedTokens: number;
  /** 단가의 구성은 소유자에게만 보인다 */
  showPrice: boolean;
};

/** CTRL 카드의 설명 줄: Alt를 세는 법, 단가의 구성, 한도 80%·100% 안내. */
const CtrlNote = ({ plans, usedTokens, showPrice }: Props) => {
  const { tokenLimit, unitPrice } = plans.ctrl;
  const ratio = tokenLimit ? usedTokens / tokenLimit : 0;
  return (
    <div className={style.root}>
      <p>{i18n.t("owner:plans.ctrl.rate")}</p>
      {showPrice && (
        <p>
          {unitPrice === TOKEN_UNIT_PRICE
            ? i18n.t("owner:plans.ctrl.split", {
                alts: TOKEN_UNIT_ALTS.toLocaleString(intlLocale()),
                price: formatKrw(unitPrice),
                ai: formatKrw(TOKEN_UNIT_AI_COST),
                service: formatKrw(unitPrice - TOKEN_UNIT_AI_COST),
              })
            : i18n.t("owner:plans.ctrl.otherPrice", { price: formatKrw(TOKEN_UNIT_PRICE) })}
        </p>
      )}
      {ratio >= 0.8 && (
        <p className={style.warn} role="status">
          {i18n.t(ratio >= 1 ? "owner:plans.ctrl.spent" : "owner:plans.ctrl.warn")}
        </p>
      )}
    </div>
  );
};

export default CtrlNote;
