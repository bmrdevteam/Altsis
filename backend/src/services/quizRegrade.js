/**
 * 정답·배점을 고친 퀴즈는 이미 낸 응답도 다시 채점한다(#2621).
 * 점수는 낼 때 한 번 계산해 응답에 저장하므로, 양식을 고친 뒤에는 옛 정답 기준 점수가 남았다.
 */
import { gradeQuizRow, quizCells } from "./quizGrade.js";
import { responseRowFilter } from "./preRegSlots.js";
import { optionSnapshot } from "./optionIds.js";
import { renameAnswers } from "./optionRename.js";

/** 채점에 쓰는 값만 모은 표시: 바뀌었을 때만 다시 채점한다. */
export const quizKeySignature = (form) =>
  JSON.stringify({
    on: Boolean(form.settings?.quizMode),
    keys: (form.fields || []).map((f) => [String(f._id), f.type, f.permission, Number(f.points) || 0, f.correctAnswer ?? null]),
  });

const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : data || {});

/** 낸 응답을 모두 다시 채점해 점수 칸만 고친다. 자동 값 조건은 그 응답을 낸 순간으로 본다(clock은 학원의 시간대). 고친 응답 수. */
export const regradeQuizRows = async (Rows, form, clock) => {
  const rows = await Rows.find({ form: form._id, ...responseRowFilter(form) }).select("data _submittedAt").lean();
  const ops = rows.map((row) => {
    const result = gradeQuizRow(form, plainData(row.data), { ...clock, now: row._submittedAt || clock?.now });
    return { updateOne: { filter: { _id: row._id }, update: { $set: Object.fromEntries(Object.entries(quizCells(result)).map(([key, value]) => [`data.${key}`, value])) } } };
  });
  if (ops.length) await Rows.bulkWrite(ops);
  return ops.length;
};

/** 양식을 고치기 전 상태: 정답 표시와 보기 목록. */
export const answerKeyBefore = (form) => ({ key: quizKeySignature(form), options: optionSnapshot(form) });

/** 양식 저장 뒤: 고친 보기 글(settleOptions의 renames)을 낸 응답에 옮기고(#2648), 정답이 바뀐 퀴즈는 다시 채점한다(#2621). */
export const syncAnswersAfterEdit = async (Rows, form, before, renames = new Map(), clock) => {
  await renameAnswers(Rows, form, renames);
  if (form.settings?.quizMode && quizKeySignature(form) !== before.key) await regradeQuizRows(Rows, form, clock);
};
