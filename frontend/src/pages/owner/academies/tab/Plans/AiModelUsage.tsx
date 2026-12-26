/**
 * 모델별 사용량: 모델마다 쓴 토큰에 배수를 곱해 Alt가 된 과정을 보인다. 학원 관리자와 소유자가 본다.
 * 금액은 싣지 않는다(원가는 AiCostReport, 소유자만). 휴대폰에서 배수가 밀려나지 않도록 표가 아니라 두 줄 목록이다.
 */
import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { TAiModelUsage, TAiModelUsageRow } from "types/aiModels";
import { formatAltCount } from "./planPricing";
import MonthSwitch from "./MonthSwitch";
import useMonthlyReport from "./useMonthlyReport";
import cost from "./AiCostReport.module.scss";
import style from "./AiModelUsage.module.scss";

const count = (n: number) => n.toLocaleString(intlLocale());
const sum = (rows: TAiModelUsageRow[], field: "calls" | "alts") => rows.reduce((total, row) => total + row[field], 0);
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const ShareBar = ({ label, rows, field }: { label: string; rows: TAiModelUsageRow[]; field: "calls" | "alts" }) => {
  const upper = percent(sum(rows.filter((row) => row.upper), field), sum(rows, field));
  return (
    <div className={style.share}>
      <span className={cost.note}>{label}</span>
      <div className={style.bar} role="img" aria-label={i18n.t("owner:plans.models.shareAria", { label, base: 100 - upper, upper })}>
        <i className={style.base} style={{ width: `${100 - upper}%` }} />
        <i className={style.upper} style={{ width: `${upper}%` }} />
      </div>
    </div>
  );
};

const Body = ({ report: { models, ownKey } }: { report: TAiModelUsage }) => {
  if (!models.length) return <p className={cost.note}>{i18n.t("owner:plans.models.empty")}</p>;
  const total = sum(models, "alts");
  return (
    <>
      <ShareBar label={i18n.t("owner:plans.models.calls")} rows={models} field="calls" />
      <ShareBar label="Alt" rows={models} field="alts" />
      <div className={style.legend}>
        <span className={style.baseKey}>{i18n.t("alter:quality.base")}</span>
        <span className={style.upperKey}>{i18n.t("alter:quality.upper")}</span>
      </div>
      <ul className={style.list}>
        {models.map((row) => (
          <li key={`${row.provider}/${row.model}/${row.beforeRate}`}>
            <div className={style.line}>
              <span className={style.name}>
                {row.name}
                <span className={`${style.badge} ${row.upper ? style.badgeUpper : ""}`}>
                  {i18n.t(row.upper ? "owner:plans.models.upper" : "owner:plans.models.base")}
                </span>
              </span>
              <span className={style.alts}>
                <b>{formatAltCount(row.alts)} Alt</b> {percent(row.alts, total)}%
              </span>
            </div>
            <div className={cost.note}>
              {i18n.t("owner:plans.models.formula", { calls: count(row.calls), tokens: count(row.tokens), rate: count(row.rate) })}
              {row.beforeRate && ` · ${i18n.t("owner:plans.models.beforeRate")}`}
            </div>
          </li>
        ))}
      </ul>
      <div className={`${style.line} ${style.total}`}>
        <span>{i18n.t("owner:plans.total")}</span>
        <span>{formatAltCount(total)} Alt</span>
      </div>
      {ownKey && <p className={style.notice}>{i18n.t("owner:plans.models.ownKey")}</p>}
    </>
  );
};

const AiModelUsage = ({ academyId }: { academyId: string }) => {
  const { report, failed, month, currentMonth, pickMonth } = useMonthlyReport<TAiModelUsage>(`academies/${academyId}/ai/model-usage`);
  return (
    <section className={cost.root} aria-label={i18n.t("owner:plans.models.title")}>
      <div className={cost.head}>
        <h3 className={cost.title}>{i18n.t("owner:plans.models.title")}</h3>
        <MonthSwitch month={month} currentMonth={currentMonth} onPick={pickMonth} />
      </div>
      <p className={cost.note}>{i18n.t("owner:plans.models.rule")}</p>
      {failed && (
        <p className={cost.warn} role="alert">
          {i18n.t("owner:plans.models.failed")}
        </p>
      )}
      {!failed && !report && <p className={cost.note}>{i18n.t("owner:loading")}</p>}
      {report && <Body report={report} />}
    </section>
  );
};

export default AiModelUsage;
