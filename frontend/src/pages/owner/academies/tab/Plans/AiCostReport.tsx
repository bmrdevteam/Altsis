/**
 * 소유자용 AI 원가 보고서: 한 달치 원가를 기능·사용자·모델별로 본다.
 * Alt와 한도는 여기서 바꾸지 않는다. 학원 관리자 화면(readOnly)에는 그리지 않고, 서버도 소유자에게만 준다.
 */
import i18n from "i18n";
import { formatDayWith, intlLocale } from "i18n/format";
import { useEffect, useState } from "react";
import Svg from "assets/svg/Svg";
import useDatabase from "hooks/useDatabase";
import { aiFeatureName } from "pages/admin/schools/tab/dashboardFormat";
import { TAiCostAmounts, TAiCostReport } from "types/aiCost";
import { formatUsd, shiftMonth } from "./aiCostModel";
import { PlanHint } from "./Index";
import { formatAltCount, tokensToAlts } from "./planPricing";
import style from "./AiCostReport.module.scss";

const PREVIEW_ROWS = 10;

const monthLabel = (month: string) => {
  const [year, index] = month.split("-").map(Number);
  return formatDayWith({ year, month: index, day: 1 }, { year: "numeric", month: "long" });
};

const keySourceLabel = (keySource: TAiCostReport["byKeySource"][number]["keySource"]) => {
  if (keySource === "platform") return i18n.t("owner:plans.cost.platform");
  if (keySource === "academy") return i18n.t("owner:plans.cost.academy");
  return i18n.t("owner:plans.cost.unknownKey");
};

type Row = TAiCostAmounts & { key: string; name: string };

const partsOf = (row: TAiCostAmounts) => [
  { key: "input", label: i18n.t("owner:plans.cost.input"), usd: row.inputUsd },
  { key: "cache", label: i18n.t("owner:plans.cost.cache"), usd: row.cacheReadUsd + row.cacheWriteUsd },
  { key: "output", label: i18n.t("owner:plans.cost.output"), usd: row.outputUsd },
  { key: "extra", label: i18n.t("owner:plans.cost.extra"), usd: row.extraUsd },
];

/** total을 주면 원가를 입력·캐시·출력·기타로 나눈 칸과 합계 줄을 함께 그린다. */
const CostTable = ({ title, rows, total }: { title: string; rows: Row[]; total?: TAiCostAmounts }) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? rows : rows.slice(0, PREVIEW_ROWS);
  return (
    <div className={`${style.tableWrap} ${total ? style.wide : ""}`}>
      <table className={style.table}>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{i18n.t("owner:plans.cost.name")}</th>
            <th scope="col">{i18n.t("owner:plans.cost.calls")}</th>
            <th scope="col">Alt</th>
            <th scope="col">{i18n.t("owner:plans.cost.amount")}</th>
            {total && partsOf(total).map((part) => <th key={part.key} scope="col">{part.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.name}</th>
              <td>{row.calls.toLocaleString(intlLocale())}</td>
              <td>{formatAltCount(row.totalAlts)}</td>
              <td>
                {(row.costUsd > 0 || !row.unpricedCalls) && formatUsd(row.costUsd)}
                {row.unpricedCalls > 0 && (
                  <span className={style.partial}>{i18n.t("owner:plans.cost.partial")}</span>
                )}
              </td>
              {total &&
                partsOf(row).map((part) => <td key={part.key}>{part.usd > 0 ? formatUsd(part.usd) : "–"}</td>)}
            </tr>
          ))}
        </tbody>
        {total && (
          <tfoot>
            <tr>
              <th scope="row">{i18n.t("owner:plans.total")}</th>
              <td>{total.calls.toLocaleString(intlLocale())}</td>
              <td>{formatAltCount(total.totalAlts)}</td>
              <td>{formatUsd(total.costUsd)}</td>
              {partsOf(total).map((part) => (
                <td key={part.key}>{formatUsd(part.usd)}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {rows.length > PREVIEW_ROWS && (
        <button type="button" className={style.more} onClick={() => setExpanded((v) => !v)}>
          {expanded
            ? i18n.t("owner:plans.cost.showLess")
            : i18n.t("owner:plans.cost.showAll", { n: rows.length })}
        </button>
      )}
    </div>
  );
};

const CostBody = ({ report }: { report: TAiCostReport }) => {
  const { total } = report;
  if (!total.calls) return <p className={style.note}>{i18n.t("owner:plans.cost.empty")}</p>;
  const unpricedModels = report.byModel.filter((row) => row.unpricedCalls > 0).map((row) => row.model);
  return (
    <>
      <div className={style.total}>
        <span className={style.totalLabel}>{i18n.t("owner:plans.cost.total")}</span>
        <strong className={style.totalValue}>{formatUsd(total.costUsd)}</strong>
        {total.estimatedUsd > 0 && (
          <span className={style.note}>
            {i18n.t("owner:plans.cost.estimated", { amount: formatUsd(total.estimatedUsd) })}
          </span>
        )}
      </div>
      <ul className={style.sources}>
        {report.byKeySource.map((row) => (
          <li key={row.keySource}>
            {keySourceLabel(row.keySource)} {formatUsd(row.costUsd)}
          </li>
        ))}
      </ul>
      {total.unpricedCalls > 0 && (
        <p className={style.warn}>
          {i18n.t("owner:plans.cost.unpriced", {
            alts: formatAltCount(tokensToAlts(total.unpricedTokens)),
            models: unpricedModels.join(", "),
          })}
        </p>
      )}
      {total.noUsageCalls > 0 && (
        <p className={style.note}>
          {i18n.t("owner:plans.cost.noUsage", { n: total.noUsageCalls.toLocaleString(intlLocale()) })}
        </p>
      )}
      <div className={style.tables}>
        <CostTable
          title={i18n.t("owner:plans.cost.byModel")}
          total={total}
          rows={report.byModel.map((row) => ({ ...row, key: `${row.provider}/${row.model}`, name: row.model }))}
        />
        <CostTable
          title={i18n.t("owner:plans.cost.byFeature")}
          rows={report.byFeature.map((row) => ({ ...row, key: row.feature, name: aiFeatureName(row.feature, row.label) }))}
        />
        <CostTable
          title={i18n.t("owner:plans.cost.byUser")}
          rows={report.byUser.map((row) => ({ ...row, key: row.user, name: `${row.userName} (${row.userId})` }))}
        />
      </div>
    </>
  );
};

const AiCostReport = ({ academyId }: { academyId: string }) => {
  const database = useDatabase();
  // 빈 값이면 서버가 한국 시간 이번 달로 정해 돌려준다.
  const [asked, setAsked] = useState("");
  const [currentMonth, setCurrentMonth] = useState("");
  const [report, setReport] = useState<TAiCostReport | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReport(null);
    setFailed(false);
    database
      .R({ location: `academies/${academyId}/ai/cost${asked ? `?month=${asked}` : ""}` })
      .then(({ report: next }: { report: TAiCostReport }) => {
        if (cancelled) return;
        setReport(next);
        if (!asked) setCurrentMonth(next.month);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyId, asked]);

  const month = asked || currentMonth;

  return (
    <section className={style.root} aria-label={i18n.t("owner:plans.cost.title")}>
      <div className={style.head}>
        <h3 className={style.title}>{i18n.t("owner:plans.cost.title")}</h3>
        <PlanHint align="left" label={i18n.t("owner:plans.cost.title")} text={i18n.t("owner:plans.cost.hint")} />
        {month && (
          <div className={style.months}>
            <button
              type="button"
              aria-label={i18n.t("owner:plans.cost.prev")}
              onClick={() => setAsked(shiftMonth(month, -1))}
            >
              <Svg type="chevronLeft" width="16px" height="16px" />
            </button>
            <span aria-live="polite">{monthLabel(month)}</span>
            <button
              type="button"
              aria-label={i18n.t("owner:plans.cost.next")}
              disabled={month >= currentMonth}
              onClick={() => setAsked(shiftMonth(month, 1))}
            >
              <Svg type="chevronRight" width="16px" height="16px" />
            </button>
          </div>
        )}
      </div>
      {failed && (
        <p className={style.warn} role="alert">
          {i18n.t("owner:plans.cost.failed")}
        </p>
      )}
      {!failed && !report && <p className={style.note}>{i18n.t("owner:loading")}</p>}
      {report && <CostBody report={report} />}
    </section>
  );
};

export default AiCostReport;
