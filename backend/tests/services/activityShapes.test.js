/** 설정 카드에서 고르는 활동 형태: 견본, 꼭 넣을 것, 문항끼리 잇기 */
import { activityExemplarNote } from "../../src/alter/core/activityExemplars.js";
import { DRAFT_SHAPES } from "../../src/alter/core/draftShapes.js";
import { describeActivityLinks } from "../../src/services/activityLinks.js";
import { ACTIVITY_FORM_TYPES, ACTIVITY_MUST_IDS, activityShape, activityShapeGuide, saidActivityShape } from "../../src/services/activityShape.js";
import { activityFullnessRules, normalizeActivityDraft } from "../../src/services/aiSkills.js";

const draftOf = (type) => JSON.parse(/<견본>\n([\s\S]*)\n<\/견본>/.exec(activityExemplarNote(type))[1]);

test.each(DRAFT_SHAPES.activity.map(({ id }) => id))("%s: 견본이 있고 서버가 받는 초안으로 읽혀도 칸이 그대로다", (type) => {
  const draft = draftOf(type);
  const read = normalizeActivityDraft(draft, { formType: type });
  expect(read.fields.map(({ label, type: kind, options, required }) => [label, kind, options, required])).toEqual(
    draft.fields.map(({ label, type: kind, options = [], required = false }) => [label, kind, options, required]),
  );
  Object.entries(draft.settings).filter(([, value]) => typeof value === "boolean").forEach(([key, value]) => expect([key, read.settings[key]]).toEqual([key, value]));
  expect(activityFullnessRules(type)).toContain(["application", "consent"].includes(type) ? "선생님이 채움" : "그 항목이나 줄을 두지 마세요");
});

test("형태의 지도: 보통 쓰는 것은 방향이고, 꼭 넣을 것은 고른 것만 적힌다", () => {
  expect(activityShapeGuide("quiz")).toBe("");
  expect(activityShapeGuide("log")).toContain("요청을 따르세요");
  expect(activityShapeGuide("quiz", ["file", "없는것"])).toContain("file 문항");
  expect(activityShapeGuide("quiz", "file")).toBe("");
  ACTIVITY_MUST_IDS.forEach((id) => expect(activityShapeGuide("general", [id])).toContain("하나도 빠뜨리지"));
});

test("요청 말에서 새 형태를 읽고, 카드에서 뺀 형태도 말로는 된다", () => {
  expect(saidActivityShape("모둠 프로젝트 동료 평가 만들어 줘")).toBe("peerReview");
  expect(saidActivityShape("동네 하천 현장 조사 활동")).toBe("fieldwork");
  expect(saidActivityShape("캠프 참가 동의서 만들어 줘")).toBe("consent");
  expect(saidActivityShape("급식 만족도 설문")).toBeNull();
  expect(activityShape("", "checklist").label).toBe(ACTIVITY_FORM_TYPES.checklist);
  expect(activityShape("", null).nameOf({ settings: {} })).toBe("활동");
  expect(activityShape("general", null).nameOf({ settings: {} })).toBe("수업 활동");
});

describe("문항끼리 잇기", () => {
  const read = (fields) => normalizeActivityDraft({ title: "x", fields }).fields;
  const ask = { label: "1. 참가하나요?", type: "radio", options: ["예", "아니요"] };

  test("앞 문항의 보기 글이 맞으면 조건부 표시가 된다", () => {
    const [first, second] = read([ask, { label: "연락처", type: "text", showWhen: { label: "1.참가하나요?", value: "예" } }]);
    expect(second.displayCondition).toEqual({ enabled: true, logic: "and", conditions: [{ fieldId: String(first._id), operator: "equals", value: "예" }] });
  });

  test("없는 문항, 없는 보기, 뒤에 있는 문항을 가리키면 늘 보인다", () => {
    const fields = read([
      { label: "먼저", type: "text", showWhen: { label: ask.label, value: "예" } },
      ask,
      { label: "가", type: "text", showWhen: { label: "없음", value: "예" } },
      { label: "나", type: "text", showWhen: { label: ask.label, value: "글쎄" } },
    ]);
    fields.forEach((field) => expect(field.displayCondition).toBeUndefined());
  });

  test("자리 수는 셀 수 있는 문항에만, 1에서 1000까지", () => {
    const fields = read([{ ...ask, seats: 12 }, { ...ask, label: "둘", seats: 0 }, { label: "글", type: "textarea", seats: 3 }, { ...ask, label: "셋", seats: "많이" }]);
    expect(fields.map(({ duplicateCheck }) => duplicateCheck?.allowedCount)).toEqual([12, undefined, undefined, undefined]);
  });

  test("다듬을 때 보이는 꼴로 바꾸었다가 되돌려도 같다", () => {
    const fields = read([{ ...ask, seats: 5 }, { label: "연락처", type: "text", showWhen: { label: ask.label, value: "예" } }]);
    const again = read(describeActivityLinks(fields));
    expect(again[0].duplicateCheck).toEqual(fields[0].duplicateCheck);
    expect(again[1].displayCondition.conditions[0]).toMatchObject({ operator: "equals", value: "예" });
  });

  test("모델이 쓰는 말로 못 바꾸는 이음은 그대로 보인다", () => {
    const slots = { _id: "1", label: "자리", type: "radio", options: ["가"], duplicateCheck: { enabled: true, mode: "preRegistration", allowedCount: 1 } };
    expect(describeActivityLinks([slots])[0].duplicateCheck).toEqual(slots.duplicateCheck);
    expect(describeActivityLinks(undefined)).toEqual([]);
  });
});
