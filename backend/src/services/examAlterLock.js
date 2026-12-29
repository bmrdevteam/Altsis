/**
 * 「Alter 끄기」를 켠 시험을 푸는 동안에는 그 사람의 Alter를 어느 기기에서든 막는다.
 * 화면에서 숨기는 것만으로는 다른 창이나 휴대폰에서 물을 수 있다.
 */
import { AltForm, QuizAttempt } from "../models/index.js";
import { examOf, examTimeOver } from "./quizExamRules.js";

export const isAlterLockedByExam = async (academyId, userId, now = new Date(), models = { Attempts: QuizAttempt(academyId), Forms: AltForm(academyId) }) => {
  const open = await models.Attempts.find({ user: userId, submittedAt: null }).select("form startedAt extraMinutes").lean();
  const started = open.filter((attempt) => attempt.startedAt);
  if (!started.length) return false;
  const forms = await models.Forms.find({ _id: { $in: started.map((attempt) => attempt.form) }, isActive: true, isDraft: { $ne: true } })
    .select("settings")
    .lean();
  const formById = new Map(forms.map((form) => [String(form._id), form]));
  return started.some((attempt) => {
    const form = formById.get(String(attempt.form));
    return Boolean(examOf(form)?.alterOff) && !examTimeOver(form, attempt, now, 0);
  });
};
