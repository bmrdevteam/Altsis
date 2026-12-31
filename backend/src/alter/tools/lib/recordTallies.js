import { withoutRowIds } from "../../../services/archiveMerge.js";
import { isKeptFromAi } from "../../../utils/archiveKeptFromAi.js";

const filled = (value) => {
  if (value == null) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.some(filled);
  if (typeof value === "object") return Object.values(value).some(filled);
  return true;
};

/** 기록 값에 글이 하나라도 있는지. 줄 번호는 값이 아니라 빼고 본다. */
export const filledRecord = (value) => filled(withoutRowIds(value));

/**
 * 항목마다 값이 든 학생 기록 수(목록 보기용, #1488). 목록이 양식 정의만 보여 「몇 건씩 있어?」에 모델이
 * 「건수는 조회되지 않는다」고 답했다. 학교 기록 문서를 한 번 읽어 항목마다 학생 수와 (여러 줄 항목은) 줄 수를 센다.
 * 빈 칸만 있는 기록은 세지 않는다(예전 40건 오답). 시험 대역(deps.countRecords)은 학생 수만 준다.
 */
const tallyItems = async (ctx, schoolId, items) => {
  if (ctx.deps?.countRecords) return Promise.all(items.map(async (item) => ({ students: await ctx.deps.countRecords(item.label, ""), rows: null })));
  const loadDocs = ctx.deps?.loadArchiveDocs || (async () => (await import("../../../models/index.js")).Archive(ctx.academyId).find({ school: schoolId }));
  const docs = await loadDocs(schoolId);
  return items.map((item) => {
    const values = docs.map((doc) => doc?.data?.[item.label]).filter(filledRecord);
    const rows = item.dataType === "array" ? values.reduce((sum, value) => sum + (Array.isArray(value) ? withoutRowIds(value).filter(filled).length : 0), 0) : null;
    return { students: values.length, rows };
  });
};

const tallyText = (items, tallies) =>
  ` 저장된 기록(학교 전체 학생 기록에서 코드가 셈, 값이 빈 기록은 뺌): ${items
    .map((item, idx) => {
      const { students, rows } = tallies[idx];
      return students ? `「${item.label}」 학생 ${students}명${rows != null ? `, ${rows}줄` : ""}` : `「${item.label}」 없음`;
    })
    .join(", ")}. 학생별 수는 get_student_records(student 「전체」, item 항목 이름).`;

/** 목록에 붙일 기록 수 문장. 세지 못하면 빈 문장(목록은 그대로 낸다). */
export const recordsLine = async (ctx, schoolId, all) => {
  const items = all.filter((item) => !isKeptFromAi(item)); // AI에 보내지 않는 항목은 몇 명인지도 세지 않는다
  if (!items.length) return "";
  try {
    return tallyText(items, await tallyItems(ctx, schoolId, items));
  } catch {
    return "";
  }
};
