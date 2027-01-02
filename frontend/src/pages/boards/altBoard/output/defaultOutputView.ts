import { TAltForm } from "types/altForm";
import { quizHandGraded } from "../quizAnswerKey";
import { TOutputView } from "./OutputViewSwitch";

/**
 * 「출력」이 있는 활동의 응답을 처음 펼칠 때의 보기.
 * 문항마다 점수를 적는 칸은 「답」에만 있으므로, 채점할 문항이 있고 채점하는 사람이면 「답」으로 연다.
 */
export const defaultOutputView = (form: TAltForm | null | undefined, canGrade: boolean): TOutputView => {
  const scored = (form?.fields || []).some(
    (field) =>
      (form?.settings.assessmentMode && !!field.gradingMethod && field.gradingMethod !== "none") ||
      (form?.settings.quizMode && quizHandGraded(field))
  );
  return canGrade && scored ? "answers" : "document";
};
