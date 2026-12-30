/** 수업 개설 화면의 초안이 개설 칸까지 채우는지(services/syllabusNewCourse.js). */
import { leavesItToMe, loadNewCourse, newCourseBlock, newCourseFields, newCourseValues } from "../../src/services/syllabusNewCourse.js";

const box = (name) => ({ type: "checkbox", id: name, name });
const cell = (text) => ({ type: "paragraph", data: { text } });
const season = {
  _id: "s1",
  subjects: { data: [["과학", "통합과학"], ["국어", "문학"]] },
  classrooms: ["과학실", "1-1"],
  formTimetable: { data: [{ type: "table", data: { table: [[cell(""), cell("월"), cell("수")], [cell("3교시"), box("월3"), box("수3")], [cell("4교시"), box("월4"), box("수4")]] } }] },
};
const formSyllabus = { data: [{ type: "table", data: { table: [[{ type: "select", id: "g", name: "등급기준", options: [{ text: "A/B/C", value: "abc" }, { text: "P/F", value: "pf" }] }]] } }] };
const courses = [
  { _id: "c1", classTitle: "물리 기초", subject: ["과학", "통합과학"], teachers: [{ _id: "me" }], time: [{ label: "월3" }] },
  { _id: "c2", classTitle: "남의 수업", subject: ["국어", "문학"], teachers: [{ _id: "other" }], classroom: "과학실", time: [{ label: "수4" }] },
];
const load = (now = {}, extra = {}) =>
  loadNewCourse({ academyId: "test", user: { _id: "me" }, season, context: { newCourse: now, formSyllabus, ...extra }, loadCourses: async () => courses });
const item = (field, value) => ({ field, value });

test("수정 화면과 에이전트가 부른 초안은 개설 칸을 만들지 않는다", async () => {
  expect(await loadNewCourse({ season, context: {}, loadCourses: async () => [] })).toBeNull();
  expect(await load({}, { fromServer: true })).toBeNull();
  expect(newCourseFields(null)).toEqual([]);
  expect(newCourseValues(null)).toEqual({ values: {}, time: [], items: [], assumed: [] });
});

test("고를 수 있는 값만 보인다: 내 수업이 있는 교시는 빠진다", async () => {
  const course = await load();
  const block = newCourseBlock(course, newCourseFields(course));
  expect(block).toContain("과학 > 통합과학 | 국어 > 문학");
  expect(block).not.toContain("월 3교시");
  expect(block).toContain("월 4교시, 수 3교시, 수 4교시");
  expect(block).toContain("물리 기초");
  expect(block).toContain("A/B/C | P/F");
});

test("고른 값을 화면에 넣을 꼴로 맞추고, 말에 없어 정한 값을 알린다", async () => {
  const course = await load();
  const out = newCourseValues(course, [item("수업명", "생활 속 화학"), item("교과", "과학 > 통합과학"), item("시간", "월 4교시, 수 3교시"), item("수강정원", "20명"), item("등급기준", "P/F")], "생활 속 화학 수업 개설해 줘");
  expect(out.values).toEqual({ 수업명: "생활 속 화학", 교과: "과학 > 통합과학", 수강정원: "20", 시간: "월 4교시, 수 3교시", 학점: "2" });
  expect(out.time.map((one) => one.label)).toEqual(["월4", "수3"]);
  expect(out.items).toEqual([item("등급기준", "P/F")]);
  expect(out.assumed).toEqual(["교과 과학 > 통합과학", "수강정원 20", "시간 월 4교시, 수 3교시"]);
});

test("목록에 없는 교과, 없는 교시, 쓰는 중인 강의실은 버린다", async () => {
  const course = await load();
  const out = newCourseValues(course, [item("교과", "체육"), item("시간", "금 1교시"), item("강의실", "과학실")], "");
  expect(out.values).toEqual({});
  const clash = newCourseValues(course, [item("시간", "수 4교시"), item("강의실", "과학실")], "수 4교시 과학실에서");
  expect(clash.values.강의실).toBeUndefined();
  expect(clash.values.시간).toBe("수 4교시");
});

test("이미 적은 칸은 이번 말에 나온 값으로만 바꾼다", async () => {
  const course = await load({ 수업명: "문학 산책", 시간: "월4", 수강정원: "15" });
  const out = newCourseValues(course, [item("수업명", "새 이름"), item("시간", "수 3교시"), item("수강정원", "30")], "정원 30명으로 바꿔 줘");
  expect(out.values).toEqual({ 수강정원: "30" });
});

test("맡긴 말은 설정 카드에서 앞 말 아래에 붙어 와도 안다", () => {
  expect(leavesItToMe("수업 개설\n알아서 정해 주세요")).toBe(true);
  expect(leavesItToMe("수업 하나 만들어 줘")).toBe(false);
});
