/** 활동 견본은 모델이 그대로 본받으므로 정답·배점·채점 기준이 틀리면 안 된다. 적힌 값을 여기서 다시 셈한다. */
import { activityExemplarNote } from "../../src/services/activityExemplars.js";
import { activityFullnessRules, normalizeActivityDraft } from "../../src/services/aiSkills.js";

const draftOf = (type) => JSON.parse(/<견본>\n([\s\S]*)\n<\/견본>/.exec(activityExemplarNote(type))[1]);
const sum = (values) => values.reduce((all, one) => all + one, 0);
const TYPES = ["quiz", "survey", "assessment", "general"];

test.each(TYPES)("%s: 서버가 받는 초안으로 읽혀도 칸이 그대로다", (type) => {
  const draft = draftOf(type);
  const read = normalizeActivityDraft(draft);
  expect(read.fields.map(({ label, type: kind, options }) => [label, kind, options])).toEqual(
    draft.fields.map(({ label, type: kind, options = [] }) => [label, kind, options]),
  );
  expect([read.settings.quizMode, read.settings.assessmentMode]).toEqual([type === "quiz", type === "assessment"]);
});

test("퀴즈: 정답이 보기에 있고, 다시 셈해도 맞고, 100점이다", () => {
  const { fields } = draftOf("quiz");
  fields.filter(({ options }) => options).forEach(({ options, correctAnswer }) => [correctAnswer].flat().forEach((one) => expect(options).toContain(one)));
  expect(sum(fields.map(({ points }) => points))).toBe(100);
  expect(fields.map(({ correctAnswer }) => correctAnswer).slice(0, 4)).toEqual([String(6 / 2), String((8 - 2) / (3 - 1)), "y = 20 − 4x", (24 - 9) / 3]);
  const spots = fields.filter(({ type }) => type === "radio").map(({ options, correctAnswer }) => options.indexOf(correctAnswer));
  expect(new Set(spots).size).toBe(spots.length);
});

test("수행평가: 안내의 배점이 채점 기준의 최고점이고, 합이 설명의 만점이다", () => {
  const { description, fields, rubrics } = draftOf("assessment");
  const tops = rubrics.map(({ title, levels }) => [title, Math.max(...levels.map(({ points }) => points))]);
  tops.forEach(([title, top]) => expect(fields[0].content).toContain(`| ${title} | ${top}점 |`));
  expect(description).toContain(`${sum(tops.map(([, top]) => top))}점`);
  expect(new Set(fields.flatMap(({ rubricKeys = [] }) => rubricKeys))).toEqual(new Set(rubrics.map(({ key }) => key)));
});

test("견본이 있는 형태는 빈 칸을 남기라고 하지 않고, 없는 형태는 전과 같다", () => {
  TYPES.forEach((type) => expect(activityFullnessRules(type)).not.toContain("선생님이 채움"));
  expect(activityExemplarNote("application")).toBe("");
  expect(activityFullnessRules("application")).toContain("선생님이 채움");
});
