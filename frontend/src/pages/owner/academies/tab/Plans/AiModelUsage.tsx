/**
 * 모델별 사용량: 모델은 토큰 × 배수, 그림과 웹 검색은 횟수 × 한 번 값으로 Alt가 된 과정을 보인다. 학원 관리자와 소유자가 본다.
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
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const nameOf = (row: TAiModelUsageRow) => (row.kind === "search" ? `${i18n.t("owner:plans.models.searchName")} · ${row.name}` : row.name);
const formulaOf = ({ kind, calls, tokens, rate = 1, each = 0 }: TAiModelUsageRow) => {
  if (kind === "model") return i18n.t("owner:plans.models.formula", { calls: count(calls), tokens: count(tokens), rate: count(rate) });
  return i18n.t(kind === "image" ? "owner:plans.models.imageFormula" : "owner:plans.models.searchFormula", { calls: count(calls), each: count(each) });
};

const Body = ({ report: { models, ownKey } }: { report: TAiModelUsage }) => {
  if (!models.length) return <p className={cost.note}>{i18n.t("owner:plans.models.empty")}</p>;
  const total = models.reduce((sum, row) => sum + row.alts, 0);
  return (
    <>
      <ul className={style.list}>
        {models.map((row) => (
          <li key={`${row.kind}/${row.provider}/${row.model}/${row.beforeRate}`}>
            <div className={style.line}>
              <span className={style.name}>{nameOf(row)}</span>
              <span className={style.alts}>
                <b>{formatAltCount(row.alts)} Alt</b> {percent(row.alts, total)}%
              </span>
            </div>
            <div className={cost.note}>
              {formulaOf(row)}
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
