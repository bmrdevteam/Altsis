import type { TPrepStudent } from "./PrepStudents";
import { EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX } from "./SkillPrepDock";

/** 설정 카드의 학생. open은 이번에 쓸 칸 가운데 빈 칸이 있는지다. */
export type TBatchStudent = TPrepStudent & { open: boolean };

const idsOf = (students: TBatchStudent[]) => students.map((s) => s.studentId);

/**
 * 처음에 골라 둘 학생. 빈 칸만 채울 때는 빈 칸이 있는 학생부터 고른다.
 * 앞에서부터 고르면 이미 다 쓴 학생만 골라 넣을 것이 0건이 된다(#3223).
 */
export const defaultStudentBatch = (students: TBatchStudent[], emptyOnly: boolean): string[] => {
  const open = emptyOnly ? students.filter((s) => s.open) : [];
  return idsOf(open.length ? open : students).slice(0, Math.min(EVAL_DRAFT_DEFAULT_BATCH, EVAL_DRAFT_MAX));
};

/** 후보가 바뀌었을 때 고른 학생을 그대로 둘지. 고른 학생에게 채울 칸이 하나도 남지 않았으면 다음 학생들을 고른다. */
export const nextStudentBatch = (prev: string[], students: TBatchStudent[], emptyOnly: boolean): string[] => {
  const kept = students.filter((s) => prev.includes(s.studentId));
  const done = emptyOnly && !kept.some((s) => s.open) && students.some((s) => s.open);
  if (!kept.length || done) return defaultStudentBatch(students, emptyOnly);
  const ids = new Set(idsOf(kept));
  return prev.filter((id) => ids.has(id)).slice(0, EVAL_DRAFT_MAX);
};

/** 학생이나 빈 칸이 바뀌었는지 견주는 글 */
export const batchKey = (students: TBatchStudent[]) => students.map((s) => `${s.studentId}:${s.open ? 1 : 0}`).join("\0");
