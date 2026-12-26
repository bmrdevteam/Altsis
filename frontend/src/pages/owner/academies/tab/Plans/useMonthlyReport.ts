/** 달마다 보는 학원 보고서 하나를 읽는다. 처음에는 서버가 정한 이번 달이다. */
import { useEffect, useState } from "react";
import useDatabase from "hooks/useDatabase";

const useMonthlyReport = <T extends { month: string }>(location: string) => {
  const database = useDatabase();
  // 빈 값이면 서버가 한국 시간 이번 달로 정해 돌려준다.
  const [asked, setAsked] = useState("");
  const [currentMonth, setCurrentMonth] = useState("");
  const [report, setReport] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReport(null);
    setFailed(false);
    database
      .R({ location: `${location}${asked ? `?month=${asked}` : ""}` })
      .then(({ report: next }: { report: T }) => {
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
  }, [location, asked]);

  return { report, failed, month: asked || currentMonth, currentMonth, pickMonth: setAsked };
};

export default useMonthlyReport;
