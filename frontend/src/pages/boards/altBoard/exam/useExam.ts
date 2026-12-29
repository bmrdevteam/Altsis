import { useCallback, useEffect, useRef, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useQuizExamAPI from "hooks/useQuizExamAPI";
import { TAltForm } from "types/altForm";
import { TMyExam, TMyExamAnswer } from "types/quizExam";
import { accountLocal } from "utils/accountStorage";
import { examOf } from "./examRules";
import useLeaveLog from "./useLeaveLog";

const SAVE_WAIT_MS = 1200;
const RETRY_MS = 5000;

type Answers = Record<string, any>;
type Input = {
  form: TAltForm | null;
  answers: Answers;
  /** 시작했거나 이어 풀 때: 문항이 담긴 활동과 저장된 답 */
  onOpen: (form: TAltForm, answers: Answers) => void;
  /** 냈을 때(시간이 끝나 서버가 낸 것 포함) */
  onDone: () => void;
  /** 낼 답(에디터 칸의 글을 올린 뒤의 답) */
  answersToSubmit: () => Promise<Answers>;
};

/** 서버가 더 받지 않는다: 시간이 끝났거나 이미 냈다. 끊김이나 잠깐의 오류와 가른다. */
const isOver = (err: any) => err?.response?.status === 409;

type Kept = { at: number; answers: Answers };

/** 이 기기에 남은 답. 그 뒤에 다른 기기에서 저장했으면 쓰지 않는다. */
const keptAnswers = (name: string, savedAt?: string | null): Answers => {
  const text = accountLocal.getItem(name);
  const kept: Kept | null = text ? JSON.parse(text) : null;
  return kept && kept.at > new Date(savedAt || 0).getTime() ? kept.answers : {};
};

/**
 * 시험을 푸는 동안의 일: 시작, 남은 시간, 답 저장, 화면 벗어남, 제출.
 * 시각은 서버 것이고, 답은 쓰는 대로 서버에 저장한다. 끊겨서 저장하지 못한 답은 이 기기에 두었다가 이어서 보낸다.
 */
export default function useExam({ form, answers, onOpen, onDone, answersToSubmit }: Input) {
  const QuizExamAPI = useQuizExamAPI();
  const settings = examOf(form);
  const formId = settings ? form!._id : "";
  const [exam, setExam] = useState<TMyExam | null>(null);
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const clockGap = useRef(0);
  const latest = useRef({ answers, onOpen, onDone, answersToSubmit });
  latest.current = { answers, onOpen, onDone, answersToSubmit };
  /** 서버에 저장된 답(견주기용 글) */
  const saved = useRef("");
  const finishing = useRef(false);
  const saving = useRef(false);
  const closed = useRef(false);
  const active = exam?.stage === "active";
  const keepName = `exam:${formId}`;

  const take = useCallback(({ exam: next, form: opened, row }: TMyExamAnswer) => {
    if (!next) return;
    clockGap.current = new Date(next.now).getTime() - Date.now();
    if (next.stage === "active") {
      closed.current = false;
      saved.current = JSON.stringify(row?.data || {});
      latest.current.onOpen(opened, { ...(row?.data || {}), ...keptAnswers(keepName, row?._updatedAt) });
    } else accountLocal.removeItem(keepName);
    setExam(next);
  }, [keepName]);

  useEffect(() => {
    if (!formId) return;
    let gone = false;
    QuizExamAPI.RQuizExam({ params: { form: formId } })
      .then((answer) => !gone && take(answer))
      .catch((err) => !gone && ALERT_ERROR(err));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  const start = async () => {
    setBusy(true);
    try {
      take(await QuizExamAPI.CQuizExamStart({ params: { form: formId } }));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const done = (by?: TMyExam["submittedBy"]) => {
    if (closed.current) return;
    closed.current = true;
    accountLocal.removeItem(keepName);
    setExam((now) => (now ? { ...now, stage: "done", submittedBy: by } : now));
    latest.current.onDone();
  };

  const save = async () => {
    const text = JSON.stringify(latest.current.answers);
    if (text === saved.current || finishing.current || saving.current) return;
    saving.current = true;
    let ok = false;
    try {
      await QuizExamAPI.UQuizExamAnswers({ params: { form: formId }, data: { data: latest.current.answers } });
      saved.current = text;
      ok = true;
      setUnsaved(false);
    } catch (err) {
      if (!isOver(err)) setUnsaved(true);
      else if (!finishing.current) done();
    } finally {
      saving.current = false;
    }
    if (!ok) return;
    if (JSON.stringify(latest.current.answers) === text) accountLocal.removeItem(keepName);
    else save(); // 저장하는 사이에 쓴 답
  };

  useEffect(() => {
    if (!active) return;
    const text = JSON.stringify(answers);
    if (text === saved.current) return;
    const kept: Kept = { at: Date.now() + clockGap.current, answers };
    accountLocal.setItem(keepName, JSON.stringify(kept));
    const timer = window.setTimeout(save, SAVE_WAIT_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, answers]);

  useEffect(() => {
    if (!active || !unsaved) return;
    const timer = window.setInterval(save, RETRY_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, unsaved]);

  /** 낸다. 시간이 끝나 낼 때는 될 때까지 다시 한다(못 내도 서버가 저장된 답으로 낸다). */
  const finish = async (timeUp = false) => {
    if (finishing.current) return;
    finishing.current = true;
    setBusy(true);
    try {
      const data = await latest.current.answersToSubmit();
      await QuizExamAPI.CQuizExamFinish({ params: { form: formId }, data: { data, timeUp } });
      done(timeUp ? "time" : "person");
    } catch (err) {
      if (isOver(err)) done(timeUp ? "time" : undefined);
      else if (timeUp) window.setTimeout(() => finish(true), RETRY_MS);
      else ALERT_ERROR(err);
    } finally {
      finishing.current = false;
      setBusy(false);
    }
  };

  const endsAt = exam?.endsAt || null;
  useEffect(() => {
    if (!active || !endsAt) {
      setLeft(null);
      return;
    }
    const end = new Date(endsAt).getTime();
    let over = false;
    const tick = () => {
      const rest = end - (Date.now() + clockGap.current);
      setLeft(Math.max(0, rest));
      if (rest > 0 || over) return;
      over = true;
      finish(true);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, endsAt]);

  // 푸는 동안 교사가 시간을 더 주면 따라간다
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      QuizExamAPI.RQuizExam({ params: { form: formId } })
        .then(({ exam: next }) => {
          if (!next) return;
          clockGap.current = new Date(next.now).getTime() - Date.now();
          if (next.stage === "done" && !finishing.current) done(next.submittedBy);
          else setExam((now) => (now && now.endsAt !== next.endsAt ? { ...now, endsAt: next.endsAt } : now));
        })
        .catch(() => undefined); // 끊긴 동안은 지금 아는 시각으로 간다
    }, 30 * 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useLeaveLog(Boolean(active && settings?.logLeave), (away) => {
    QuizExamAPI.CQuizExamLeave({ params: { form: formId }, data: { away } }).catch(() => undefined); // 끊긴 때의 기록은 남길 수 없다
  });

  return { settings, exam, active, left, busy, unsaved, start, finish };
}
