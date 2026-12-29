import i18n from "i18n";
import { useState } from "react";
import { countKey } from "i18n/countKey";
import { clockText } from "./examRules";
import { TExamAttempts } from "./useExamAttempts";
import style from "./exam.module.scss";

const MORE_MINUTES = 10;

/** 제출 현황의 한 줄: 푸는 중인지, 남은 시간, 벗어남, 시간 더 주기 */
const ExamProgress = ({ userId, attempts }: { userId: string; attempts: TExamAttempts }) => {
  const [busy, setBusy] = useState(false);
  const mine = attempts.list.find((one) => one.userId === userId);
  const active = Boolean(mine?.startedAt && !mine.submittedAt);
  const give = async () => {
    setBusy(true);
    await attempts.addMinutes(userId, MORE_MINUTES);
    setBusy(false);
  };
  return (
    <span className={style.progress}>
      {mine && mine.leaves.length > 0 && <em>{i18n.t(countKey("forms:quizGrade.leaves", mine.leaves.length), { n: mine.leaves.length })}</em>}
      <b className={active ? style.active : ""}>
        {i18n.t(active ? "forms:exam.progress.active" : "forms:exam.progress.waiting")}
        {active && mine?.endsAt && ` ${clockText(new Date(mine.endsAt).getTime() - attempts.now)}`}
      </b>
      {!active && mine && mine.extraMinutes > 0 && <span>{i18n.t("forms:exam.progress.extra", { n: mine.extraMinutes })}</span>}
      {attempts.timed && (
        <button type="button" onClick={give} disabled={busy} aria-label={i18n.t("forms:exam.progress.moreLabel", { name: mine?.userName || userId })}>
          {i18n.t("forms:exam.progress.more")}
        </button>
      )}
    </span>
  );
};

export default ExamProgress;
