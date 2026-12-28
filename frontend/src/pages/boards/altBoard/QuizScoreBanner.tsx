import i18n from "i18n";
import { ReactNode } from "react";
import { countKey } from "i18n/countKey";
import { TAltFormField } from "types/altForm";
import { quizScoreKey } from "./pointsKeys";
import { quizHandGraded } from "./quizAnswerKey";
import style from "./quizGrading.module.scss";

type RowData = Record<string, any> | undefined;

/** 지금 이 응답자에게 점수(정답)를 보이는가. 거르는 일은 서버가 하고(quizReveal.js), 화면은 같은 규칙으로 자리를 낸다. */
export const quizResultOpen = (reveal: string | undefined, data: RowData, closed: boolean) => {
  if (reveal === "immediately") return true;
  if (reveal === "afterGrading") return !data?._quiz_pending && data?._quiz_score != null;
  return reveal === "afterDeadline" && closed;
};

/** 표의 점수 칸: 45 / 60, 채점할 문항이 남았으면 그 수도 */
export const quizScoreCell = (data: RowData) => {
  if (data?._quiz_score == null) return "-";
  const score = `${data._quiz_score} / ${data._quiz_total || 0}`;
  return data._quiz_pending ? `${score} (${i18n.t("forms:quizGrade.pending", { n: data._quiz_pending })})` : score;
};

/** 점수 줄. children은 오른쪽에 놓인다(교사의 저장 단추). */
const QuizScoreBanner = ({ data, children }: { data: RowData; children?: ReactNode }) => {
  if (data?._quiz_score == null) return null;
  const total = data._quiz_total || 0;
  return (
    <div className={style.banner}>
      <strong>{i18n.t(`forms:${quizScoreKey(total)}`, { score: data._quiz_score, total })}</strong>
      {data._quiz_pending > 0 && <span className={style.pending}>{i18n.t(countKey("forms:quizGrade.left", data._quiz_pending), { n: data._quiz_pending })}</span>}
      {children}
    </div>
  );
};

/** 응답자가 보는 직접 채점한 문항의 점수. 정답이 열리기 전에는 서버가 문항별 점수를 보내지 않는다. */
export const QuizFieldScore = ({ field, data }: { field: TAltFormField; data: RowData }) => {
  const score = data?._quiz_fieldScores?.[field._id];
  if (score == null || !quizHandGraded(field)) return null;
  return <p className={style.fieldScore}>{i18n.t("forms:quizGrade.fieldScore", { score, max: field.points })}</p>;
};

export default QuizScoreBanner;
