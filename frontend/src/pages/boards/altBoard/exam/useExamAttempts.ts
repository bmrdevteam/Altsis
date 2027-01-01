import { useCallback, useEffect, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useQuizExamAPI from "hooks/useQuizExamAPI";
import { TAltForm } from "types/altForm";
import { TExamAttempt } from "types/quizExam";
import { examOf } from "./examRules";

const REFRESH_MS = 20 * 1000;

export type TExamAttempts = {
  isExam: boolean;
  timed: boolean;
  list: TExamAttempt[];
  /** 서버 시각으로 본 지금(ms) */
  now: number;
  addMinutes: (userId: string, minutes: number) => Promise<void>;
};

/** 교사가 보는 응시 상황. 시험이 아니면 묻지 않는다. 열어 두는 동안 새로 읽는다. */
export default function useExamAttempts(form: Pick<TAltForm, "_id" | "settings">): TExamAttempts {
  const QuizExamAPI = useQuizExamAPI();
  const exam = examOf(form);
  const formId = exam ? form._id : "";
  const [list, setList] = useState<TExamAttempt[]>([]);
  const [gap, setGap] = useState(0);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    const { now, attempts } = await QuizExamAPI.RQuizExamAttempts({ params: { form: formId } });
    setGap(new Date(now).getTime() - Date.now());
    setList(attempts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  useEffect(() => {
    if (!formId) return;
    load().catch(ALERT_ERROR);
    const refresh = window.setInterval(() => load().catch(() => undefined), REFRESH_MS); // 끊긴 동안은 마지막에 읽은 것을 보인다
    const clock = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(refresh);
      window.clearInterval(clock);
    };
  }, [formId, load]);

  const addMinutes = async (userId: string, minutes: number) => {
    try {
      await QuizExamAPI.UQuizExamExtraTime({ params: { form: formId }, data: { userId, minutes } });
      await load();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return { isExam: Boolean(exam), timed: Boolean(exam?.minutes || form.settings.closeAt), list, now: Date.now() + gap, addMinutes };
}
