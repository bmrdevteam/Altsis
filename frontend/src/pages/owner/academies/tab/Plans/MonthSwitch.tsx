/** 달 고르기 「‹ 2026년 12월 ›」. AI 원가, 모델별 사용량, 소유자 사용량이 함께 쓴다. */
import i18n from "i18n";
import { formatDayWith } from "i18n/format";
import Svg from "assets/svg/Svg";
import { shiftMonth } from "./aiCostModel";
import style from "./AiCostReport.module.scss";

const monthLabel = (month: string) => {
  const [year, index] = month.split("-").map(Number);
  return formatDayWith({ year, month: index, day: 1 }, { year: "numeric", month: "long" });
};

type Props = {
  month: string;
  /** 볼 수 있는 첫 달. 없으면 끝없이 뒤로 간다 */
  firstMonth?: string;
  currentMonth: string;
  onPick: (month: string) => void;
};

const MonthSwitch = ({ month, firstMonth, currentMonth, onPick }: Props) =>
  month ? (
    <div className={style.months}>
      <button
        type="button"
        aria-label={i18n.t("owner:plans.cost.prev")}
        disabled={!!firstMonth && month <= firstMonth}
        onClick={() => onPick(shiftMonth(month, -1))}
      >
        <Svg type="chevronLeft" width="16px" height="16px" />
      </button>
      <span aria-live="polite">{monthLabel(month)}</span>
      <button
        type="button"
        aria-label={i18n.t("owner:plans.cost.next")}
        disabled={month >= currentMonth}
        onClick={() => onPick(shiftMonth(month, 1))}
      >
        <Svg type="chevronRight" width="16px" height="16px" />
      </button>
    </div>
  ) : null;

export default MonthSwitch;
