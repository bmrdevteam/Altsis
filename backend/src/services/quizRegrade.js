/**
 * 정답·배점을 고친 퀴즈는 이미 낸 응답도 다시 채점한다(#2621).
 * 점수는 낼 때 한 번 계산해 응답에 저장하므로, 양식을 고친 뒤에는 옛 정답 기준 점수가 남았다.
 */
import { gradeQuizRow } from "./quizGrade.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";

/** 채점에 쓰는 값만 모은 표시: 바뀌었을 때만 다시 채점한다. */
export const quizKeySignature = (form) =>
  JSON.stringify({
    on: Boolean(form.settings?.quizMode),
    keys: (form.fields || []).map((f) => [String(f._id), f.type, f.permission, Number(f.points) || 0, f.correctAnswer ?? null]),
  });

const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : data || {});

/** 낸 응답을 모두 다시 채점해 점수 칸만 고친다. 고친 응답 수. */
export const regradeQuizRows = async (Rows, form) => {
  const rows = await Rows.find({ form: form._id, ...submittedSheetRowFilter() }).select("data").lean();
  const ops = rows.map((row) => {
    const result = gradeQuizRow(form, plainData(row.data));
    return { updateOne: { filter: { _id: row._id }, update: { $set: { "data._quiz_score": result.score, "data._quiz_total": result.total, "data._quiz_fieldResults": result.fieldResults } } } };
  });
  if (ops.length) await Rows.bulkWrite(ops);
  return ops.length;
};
