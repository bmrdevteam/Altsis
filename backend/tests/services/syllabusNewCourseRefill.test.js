/** 개설 칸을 빠뜨린 답이면 그 칸만 한 번 더 받는다(services/syllabusNewCourse.js missedOpenFields). */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/services/syllabusNewCourse.js", () => {
  const real = jest.requireActual("../../src/services/syllabusNewCourse.js");
  return { ...real, loadNewCourse: (args) => real.loadNewCourse({ ...args, loadCourses: async () => [] }) };
});

import { executeSyllabusDraftSkill } from "../../src/services/aiSkills.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const box = (name) => ({ type: "checkbox", id: name, name });
const cell = (text) => ({ type: "paragraph", data: { text } });
const season = {
  _id: "s1",
  subjects: { data: [["과학", "통합과학"]] },
  classrooms: [],
  formTimetable: { data: [{ type: "table", data: { table: [[cell(""), cell("월")], [cell("3교시"), box("월3")]] } }] },
};
const formSyllabus = { data: [{ type: "table", data: { table: [[{ type: "input", id: "i1", name: "수업목표" }]] } }] };
const run = (newCourse = {}) =>
  executeSyllabusDraftSkill({ academyId: "test", user: { _id: "u1", userId: "t1" }, academy: academy(), season, school: null, context: { formSyllabus, newCourse }, message: "생태 지도 만들기 수업 개설해 줘" });
const reply = (values) => JSON.stringify({ summary: "요약", items: Object.entries(values).map(([field, value]) => ({ field, value })) });
const OPEN = { 수업명: "생태 지도 만들기", 교과: "과학 > 통합과학", 시간: "월 3교시", 수강정원: "20" };

beforeEach(() => fakeProvider.reset());

test("한 번에 다 오면 다시 부르지 않는다. 개설 칸은 작성 대상 목록에 함께 있다", async () => {
  fakeProvider.reply(reply({ ...OPEN, 수업목표: "지도를 그린다" }));
  const out = await run();
  expect(fakeProvider.calls).toHaveLength(1);
  expect(fakeProvider.userText(0)).toContain('- "수업명"\n- "교과"\n- "시간"\n- "수강정원"\n- "수업목표"');
  expect(out.draft.basics).toMatchObject({ 수업명: "생태 지도 만들기", 시간: "월 3교시", 학점: "1" });
});

test("개설 칸이 빠지면 그 칸만 다시 받아 채우고, 쓴 글은 그대로 둔다", async () => {
  fakeProvider.reply(reply({ 수업목표: "지도를 그린다" })).reply(reply(OPEN));
  const out = await run();
  expect(fakeProvider.calls).toHaveLength(2);
  expect(fakeProvider.userText(1)).toContain("지도를 그린다");
  expect(out.draft.basics).toMatchObject({ 수업명: "생태 지도 만들기", 교과: "과학 > 통합과학" });
  expect(out.draft.items).toEqual([{ field: "수업목표", value: "지도를 그린다" }]);
  expect(out.text).toContain("제가 정한 칸");
});

test("다시 받기가 실패해도 초안은 나온다", async () => {
  fakeProvider.reply(reply({ 수업목표: "지도를 그린다" })).fail(new Error("다시 받기 실패"));
  expect((await run()).draft.items).toHaveLength(1);
});
