import i18n from "i18n";
import { useEffect, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useQuizExamAPI from "hooks/useQuizExamAPI";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import { clockLabel } from "./formDates";
import { countKey } from "i18n/countKey";
import { TAltForm, TAltFormField } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import { TExamAttempt } from "types/quizExam";
import { examOf } from "./exam/examRules";
import QuizScoreBanner from "./QuizScoreBanner";
import { quizHandGraded } from "./quizAnswerKey";
import style from "./quizGrading.module.scss";

type Input = { form: TAltForm | null | undefined; row: TAltSheetRow | null | undefined; canGrade: boolean; onSaved: (row: TAltSheetRow) => void };

const secondsText = (seconds: number) =>
  seconds < 60 ? i18n.t("forms:quizGrade.seconds", { n: seconds }) : i18n.t("forms:quizGrade.minutes", { m: Math.floor(seconds / 60), n: seconds % 60 });

/**
 * 교사가 응답 하나를 펼쳐 보는 자리의 퀴즈 채점: 점수 줄(저장 단추), 문항마다 점수, 화면 벗어남.
 * 고친 점수는 「저장」을 눌러야 들어간다. 저장하면 총점은 서버가 다시 센다.
 */
export default function useQuizGrading({ form, row, canGrade, onSaved }: Input) {
  const QuizExamAPI = useQuizExamAPI();
  const quiz = Boolean(form?.settings.quizMode);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [attempts, setAttempts] = useState<TExamAttempt[]>([]);
  const rowId = row?._id;
  const examFormId = canGrade && examOf(form) ? form!._id : "";

  useEffect(() => setDraft({}), [rowId]);
  useEffect(() => {
    setAttempts([]);
    if (!examFormId) return;
    let gone = false;
    QuizExamAPI.RQuizExamAttempts({ params: { form: examFormId } })
      .then(({ attempts: list }) => !gone && setAttempts(list))
      .catch((err) => !gone && ALERT_ERROR(err));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examFormId]);

  const manual: Record<string, number> = row?.data?._quiz_manual || {};
  const scoreText = (field: TAltFormField) => draft[field._id] ?? (manual[field._id] == null ? "" : String(manual[field._id]));
  const wrong = (field: TAltFormField) => {
    const text = scoreText(field);
    return text !== "" && !(Number(text) >= 0 && Number(text) <= Number(field.points));
  };
  const hand = (form?.fields || []).filter(quizHandGraded);
  const changed = hand.filter((field) => scoreText(field) !== (manual[field._id] == null ? "" : String(manual[field._id])));
  const dirty = quiz && changed.length > 0;

  const save = async () => {
    const bad = changed.find(wrong);
    if (bad) return document.getElementById(`quiz-score-${bad._id}`)?.focus();
    setSaving(true);
    try {
      const scores = Object.fromEntries(changed.map((field) => [field._id, scoreText(field) === "" ? null : Number(scoreText(field))]));
      const { row: saved } = await QuizExamAPI.UQuizRowScores({ params: { form: form!._id, row: rowId! }, data: { scores } });
      onSaved(saved);
      setDraft({});
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  const leaves = attempts.find((one) => one.userId === row?._respondentId)?.leaves || [];

  const header = quiz && row && (
    <>
      <QuizScoreBanner data={row.data}>
        {canGrade && hand.length > 0 && (
          <Button className={style.save} onClick={save} disabled={!dirty || saving}>
            {i18n.t("forms:builder.action.save")}
          </Button>
        )}
      </QuizScoreBanner>
      {leaves.length > 0 && (
        <div className={style.leaves}>
          <Svg type="logout" width="18px" height="18px" />
          <strong>{i18n.t(countKey("forms:quizGrade.leaves", leaves.length), { n: leaves.length })}</strong>
          <span>{leaves.map((one) => `${clockLabel(one.at)} ${secondsText(one.seconds)}`).join(", ")}</span>
        </div>
      )}
    </>
  );

  /** 문항 하나의 점수: 직접 채점하는 문항이면 칸, 아니면 받은 점수 */
  const fieldScore = (field: TAltFormField) => {
    if (!quiz || !row || !(Number(field.points) > 0)) return null;
    if (canGrade && quizHandGraded(field)) {
      return (
        <label className={style.scoreRow}>
          <span>{i18n.t("forms:quizGrade.score")}</span>
          <input
            id={`quiz-score-${field._id}`}
            type="number"
            inputMode="decimal"
            min={0}
            max={field.points}
            step="any"
            value={scoreText(field)}
            aria-invalid={wrong(field)}
            disabled={saving}
            onChange={(e) => setDraft((now) => ({ ...now, [field._id]: e.target.value }))}
          />
          <span>/ {i18n.t(countKey("forms:renderer.quiz.points", field.points), { n: field.points })}</span>
        </label>
      );
    }
    const score = row.data?._quiz_fieldScores?.[field._id];
    if (score == null) return null;
    return <p className={`${style.fieldScore} ${score > 0 ? style.right : style.wrong}`}>{i18n.t("forms:quizGrade.fieldScore", { score, max: field.points })}</p>;
  };

  return { header, fieldScore, dirty };
}
