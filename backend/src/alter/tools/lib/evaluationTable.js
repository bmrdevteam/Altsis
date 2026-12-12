/**
 * 붙여 넣은 학생 표(lib/pastedTable.js) → 수업 평가에 넣을 칸(entries).
 *
 * 어느 열이 어느 평가 항목인지, 줄이 어느 수강생인지는 모델이 아니라 여기서 정한다. 값 검사·덮어쓰기 규칙은
 * 한 칸씩 넣을 때와 같은 planEvaluationSave가 맡는다(선택지에 없는 값, 숫자가 아닌 점수, 이미 쓴 칸).
 *  - 열: 평가 양식에서 교사가 쓰는 항목 이름과 같거나 줄임말(세특)로 하나만 맞을 때. 맞지 않는 열은 열 단위로 한 번만 알린다.
 *  - 학생: 아이디 열이 있으면 아이디로, 없거나 맞지 않으면 이름으로 찾는다.
 *  - 빈 칸은 넣지 않는다(지우라는 뜻이 아니다).
 */

import { matchField, matchStudent, teacherFields } from "./evaluationWrite.js";

/**
 * @param {{ table: ReturnType<import("./pastedTable.js").studentTableFrom>, form: object[], rows: object[] }} args
 * @returns {{ entries: Array<{ student: string, label: string, value: string }>, used: Array<{ header: string, label: string }>, problems: string[] }}
 */
export const tableEntries = ({ table, form = [], rows = [] }) => {
  if (!table) return { entries: [], used: [], problems: ["이번 턴에 붙여 넣거나 첨부한 학생 표가 없습니다"] };
  const fields = teacherFields(form);
  const problems = [];
  const used = [];
  for (const column of table.columns) {
    const which = matchField(fields, column.header);
    if (which.field) {
      if (used.some((one) => one.label === which.field.label)) {
        problems.push(`표의 「${column.header}」 열: 「${which.field.label}」 항목에 맞는 열이 둘 이상이라 앞 열만 넣습니다`);
        continue;
      }
      used.push({ index: column.index, header: column.header, label: which.field.label });
      continue;
    }
    problems.push(
      which.ambiguous
        ? `표의 「${column.header}」 열: 맞는 평가 항목이 여럿입니다(${which.ambiguous.map((item) => item.label).join(", ")}). 열 이름을 항목 이름 그대로 바꿔 주세요`
        : `표의 「${column.header}」 열: 이 학기 평가 양식의 교사 항목이 아니라 넣지 않습니다`
    );
  }
  const entries = [];
  for (const student of table.students) {
    const byId = student.id ? matchStudent(rows, student.id) : { none: true };
    const who = byId.row ? student.id : student.name || student.id;
    for (const column of used) {
      const value = String(student.cells[column.index] ?? "").trim();
      if (!value) continue;
      entries.push({ student: who, label: column.label, value });
    }
  }
  if (used.length && !entries.length) problems.push("표의 평가 열이 모두 비어 있습니다");
  return { entries, used: used.map(({ header, label }) => ({ header, label })), problems };
};
