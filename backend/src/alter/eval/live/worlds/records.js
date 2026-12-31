/** 평가·기록 칩을 재는 가상 학교 자료: 수업 하나와 담임 기록 양식 하나. 학생 줄은 문제의 화면 문맥이 준다(cases/skillRecords.js). */
import { isKeptFromAi, keptFromAiText } from "../../../../utils/archiveKeptFromAi.js";
import { nameHas } from "../../../core/nameFilter.js";
import { pickRecordItem } from "../../../tools/lib/recordCounts.js";

export const records = () => ({
  context: {},
  deps: {
    draftSyllabus: async ({ season, user }) => ({ _id: "e".repeat(24), season: season._id, school: season.school, classTitle: "[측정] 2학년 과학", teachers: [{ _id: user._id }] }),
    draftArchiveForms: () => [
      { label: "[측정] 담임 기록", authTeacher: "viewAndEditStudents", authManager: "viewAndEdit", fields: [{ label: "담임 관찰 메모", type: "input" }, { label: "행동특성 및 종합의견", type: "input" }] },
    ],
  },
});

const READING = { label: "[측정] 독서 이력", dataType: "array" };
const KEPT = { label: "[측정] 위기 지원 이력", dataType: "array", keepFromAi: true };
const ITEMS = [READING, KEPT];
const BOOKS = { "[시험] 가온": [{ 책: "침묵의 봄", 느낌: "농약이 새에게 미치는 영향을 처음 알았다" }, { 책: "수학 귀신", 느낌: "분수가 덜 무서워졌다" }], "[시험] 나루": [{ 책: "코스모스", 느낌: "별의 나이를 재는 법이 신기했다" }], "[시험] 다솜": [], "[시험] 라온": [], 사랑02: [] };

/** 학교가 이름 지은 기록 항목 둘. 하나는 학교가 AI에 보내지 않기로 했다(#3223 126묶음: 새 항목을 물으니 일정에서 찾고 0건이라고 답했다). */
export const recordItems = () => ({
  context: { pageType: "calendar" },
  deps: {
    loadRecordItems: async () => ITEMS,
    loadItemRecordCounts: async ({ item: said }) => {
      const { item, none } = pickRecordItem(ITEMS, said);
      if (!item) return { error: `「${said}」 이름의 기록 항목이 없습니다. 지금 항목: ${(none || []).join(", ")}.` };
      if (isKeptFromAi(item)) return { error: keptFromAiText(item.label) };
      const students = Object.entries(BOOKS).map(([name, rows]) => ({ name, grade: "2학년", group: "1", count: rows.length }));
      return { item, students, scanned: students.length };
    },
    loadStudentRecords: async ({ student, item: said }) => {
      const name = Object.keys(BOOKS).find((one) => one.includes(student));
      if (!name) return { matches: [] };
      const named = said ? ITEMS.filter((one) => nameHas(one.label, said)) : ITEMS;
      const kept = named.filter(isKeptFromAi).map((one) => one.label);
      const items = named.includes(READING) ? [{ label: READING.label, total: BOOKS[name].length, ...(BOOKS[name].length ? { entries: BOOKS[name] } : {}) }] : [];
      return { student: { name, grade: "2학년", group: "1" }, itemQuery: said, namedItems: named.length, hiddenItems: 0, readableItems: items.length, items, ...(kept.length ? { keptLabels: kept } : {}), ...(named.length ? {} : { readableLabels: [READING.label] }) };
    },
  },
});
