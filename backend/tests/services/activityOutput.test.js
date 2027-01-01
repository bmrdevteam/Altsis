/** 활동의 출력 양식: 저장할 모양, 옮길 때 칸 번호 잇기, 기본 템플릿의 문서. */
import { OUTPUT_MAX_LENGTH, outputOf, outputTooLong, outputsByForm, remapOutput } from "../../src/utils/activityOutput.js";
import { exportBoardActivity, importBoardActivity } from "../../src/services/templateConverter/boardActivity.js";
import { ACTIVITY_TEMPLATES, buildActivityPayload } from "../../scripts/lib/templateSeeds/activities.js";
import { ACTIVITY_OUTPUTS } from "../../scripts/lib/templateSeeds/outputs.js";

const content = '<div data-output-approval="a"></div>\n\n<p><span data-output="field:b">금액</span> <span data-output="sum:c:%EA%B8%88%EC%95%A1">합계</span> <span data-output="school">학교 이름</span></p>';
const form = {
  title: "품의",
  fields: [
    { _id: "a", label: "결재", type: "approval" },
    { _id: "b", label: "금액", type: "number" },
    { _id: "c", label: "내역", type: "docResponse" },
  ],
  settings: {},
  output: { content },
};

test("빈 글, 너무 긴 글, 글이 아닌 값은 출력 양식이 아니다", () => {
  for (const value of [null, undefined, {}, { content: "  " }, { content: 3 }, { content: "가".repeat(OUTPUT_MAX_LENGTH + 1) }]) expect(outputOf(value)).toBeUndefined();
  expect([outputTooLong({ content: "가".repeat(OUTPUT_MAX_LENGTH + 1) }), outputTooLong({ content: "글" }), outputTooLong(undefined)]).toEqual([true, false, false]);
  expect(outputOf({ content: "글", other: 1 })).toEqual({ content: "글" });
});

test("자리의 칸 번호만 바꾸고, 모르는 번호와 학교 이름은 그대로 둔다", () => {
  const moved = remapOutput(content, new Map([["a", "A1"], ["b", "B1"]]));
  expect(moved).toContain('data-output-approval="A1"');
  expect(moved).toContain('data-output="field:B1"');
  expect(moved).toContain('data-output="sum:c:%EA%B8%88%EC%95%A1"');
  expect(moved).toContain('data-output="school"');
});

test.each(["clone", "file", "template"])("%s: 새 활동의 문서가 새 칸을 가리킨다", (purpose) => {
  const made = importBoardActivity(exportBoardActivity(form, purpose), { trusted: purpose === "clone" });
  const [a, b, c] = made.fields.map(({ _id }) => _id);
  expect(made.output.content).toBe(remapOutput(content, new Map([["a", a], ["b", b], ["c", c]])));
  expect(new Set([a, b, c, "a", "b", "c"]).size).toBe(6);
});

test("출력 양식이 없는 활동은 옮겨도 없다", () => {
  const { output, ...plain } = form;
  expect(exportBoardActivity(plain, "clone")).not.toHaveProperty("output");
  expect(importBoardActivity(exportBoardActivity(plain, "file"))).not.toHaveProperty("output");
  expect(outputsByForm([{ _id: 1, ...plain }, { _id: 2, output }])).toEqual({ 2: { content } });
});

describe("기본 템플릿의 문서", () => {
  const all = Object.entries(ACTIVITY_OUTPUTS).map(([name, parts]) => [name, buildActivityPayload(ACTIVITY_TEMPLATES[name], parts)]);

  test("정의에 있는 활동에만 있고, 결재받는 활동은 예약을 빼고 모두 문서가 있다", () => {
    expect(Object.keys(ACTIVITY_OUTPUTS).filter((name) => !ACTIVITY_TEMPLATES[name])).toEqual([]);
    const approved = Object.entries(ACTIVITY_TEMPLATES).filter(([, { fields }]) => fields.some(({ type }) => type === "approval"));
    expect(approved.map(([name]) => name).filter((name) => !ACTIVITY_OUTPUTS[name])).toEqual(["activity-reservation.json"]);
  });

  test.each(all)("%s: 낸 사람이 답하는 칸이 문서에 모두 있다", (_name, payload) => {
    const placed = payload.output.content;
    const missing = payload.fields.filter(({ _id, type, permission }) => type !== "content" && permission !== "owner" && ![`:${_id}"`, `:${_id}:`].some((mark) => placed.includes(mark)) && !placed.includes(`approval="${_id}"`));
    expect(missing.map(({ label }) => label)).toEqual([]);
  });
});
