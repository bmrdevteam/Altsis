/** 소유자 「사용량」: 모든 아카데미의 한 달. 보기만 한다. */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Loading from "components/loading/Loading";
import { Segmented } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import OwnerMenu from "pages/owner/OwnerMenu";
import MonthSwitch from "pages/owner/academies/tab/Plans/MonthSwitch";
import useMonthlyReport from "pages/owner/academies/tab/Plans/useMonthlyReport";
import LimitView from "./LimitView";
import VisitView from "./VisitView";
import { TUsageReport } from "./usageModel";
import style from "./usage.module.scss";

const VIEWS = ["limits", "visits"] as const;

const OwnerUsage = () => {
  const { t } = useTranslation("owner");
  const [view, setView] = useState<(typeof VIEWS)[number]>("limits");
  const { report, failed, month, currentMonth, pickMonth } = useMonthlyReport<TUsageReport>("platform/usage");
  const [firstMonth, setFirstMonth] = useState("");
  // 다음 달을 읽는 동안에도 단추가 잠긴 채로 있게 기억한다
  if (report && report.firstMonth !== firstMonth) setFirstMonth(report.firstMonth);

  return (
    <OwnerMenu current="usage">
      <PageActions>
        <Segmented
          label={t("usage.title")}
          value={view}
          options={VIEWS.map((value) => ({ value, label: t(`usage.view.${value}` as const) }))}
          onChange={setView}
        />
        <MonthSwitch month={month} firstMonth={firstMonth} currentMonth={currentMonth} onPick={pickMonth} />
      </PageActions>
      {failed && <p role="alert">{t("usage.failed")}</p>}
      {!report && !failed && <Loading height={"50vh"} />}
      {report && (
        <>
          {view === "limits" ? <LimitView academies={report.academies} /> : <VisitView report={report} />}
          {report.failed.length > 0 && (
            <p role="alert" className={style.empty}>
              {t("usage.failedSome", { names: report.failed.join(", ") })}
            </p>
          )}
        </>
      )}
    </OwnerMenu>
  );
};

export default OwnerUsage;
