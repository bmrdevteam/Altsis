import i18n from "i18n";
import { TAltForm } from "types/altForm";
import { quizAnswerMissing, quizPointsMissing } from "./quizAnswerKey";

/** 퀴즈를 공개하기 전에 채점에서 빠지는 문항을 짚는다. 활동을 공개하는 단추는 모두 이것을 거친다. false면 공개하지 않는다 */
export const confirmQuizPublish = ({ fields, settings }: Pick<TAltForm, "fields"> & { settings: Pick<TAltForm["settings"], "quizMode"> }) => {
  if (!settings.quizMode) return true;
  const noAnswer = quizAnswerMissing(fields).join(", ");
  const noPoints = quizPointsMissing(fields).join(", ");
  if (!noAnswer && !noPoints) return true;
  const lines = [
    noAnswer && i18n.t("forms:builder.quiz.noAnswer", { names: noAnswer }),
    noPoints && i18n.t("forms:builder.quiz.noPoints", { names: noPoints }),
    i18n.t("forms:builder.quiz.publishUngraded"),
  ];
  return window.confirm(lines.filter(Boolean).join("\n"));
};
