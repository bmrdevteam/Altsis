import i18n from "i18n";
import { TMyAiUsage } from "types/dashboard";
import { formatAlt } from "pages/admin/schools/tab/dashboardFormat";
import { getUsageMeter, remainingPercent } from "utils/aiUsageMeter";
import style from "./AiUsageBar.module.scss";

type Props = {
  usage: TMyAiUsage | null;
  /** 쓴 양과 막대만(설명 글 없이) */
  brief?: boolean;
};

const AiUsageBar = ({ usage, brief }: Props) => {
  if (!usage) return null;
  const meter = getUsageMeter(usage);
  const remain = remainingPercent(meter);
  return (
    <div
      className={[
        style.usageBar,
        meter.exceeded
          ? style.usageBarExceeded
          : meter.warn
            ? style.usageBarWarn
            : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-live="polite"
      role="status"
    >
      <div className={style.usageBarMeta}>
        {/* 새 디자인에서만 보인다 (기존 스타일은 display: none) */}
        {!brief && remain != null && (
          <span className={style.usageBarRemain}>{i18n.t("common:ui.ai.remain", { n: remain })}</span>
        )}
        {!brief && (
          <span className={style.usageBarLabel}>{i18n.t("common:ui.ai.today")}</span>
        )}
        <span className={style.usageBarValue}>
          {meter.limit != null
            ? `${formatAlt(meter.used)} / ${formatAlt(meter.limit)} Alt`
            : `${formatAlt(meter.used)} Alt`}
        </span>
        {meter.exceeded && (
          <span className={style.usageBarHint}>{i18n.t("common:ui.ai.exceeded")}</span>
        )}
        {!brief && meter.limit != null && (
          <span className={style.usageBarReset}>{i18n.t("common:ui.ai.resets")}</span>
        )}
      </div>
      {meter.ratio != null && (
        <div
          className={style.usageTrack}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(meter.ratio * 100)}
          aria-label={i18n.t("common:ui.ai.aria")}
        >
          <div
            className={style.usageFill}
            style={{
              width: `${Math.max(
                meter.ratio * 100,
                meter.used > 0 ? 2 : 0
              )}%`,
            }}
          />
        </div>
      )}
    </div>
  );
};

export default AiUsageBar;
