import { renameAnswers } from "../../src/services/optionRename.js";
import { optionSnapshot, settleOptions } from "../../src/services/optionIds.js";
import { answerKeyBefore, syncAnswersAfterEdit } from "../../src/services/quizRegrade.js";

// #2648: 보기 글을 고치면 정답은 새 글을 따라가는데 낸 응답은 옛 글로 남아, 다시 채점하면 틀림이 됐다.
const form = (options, extra = {}) => ({
  _id: "f1",
  settings: { quizMode: true },
  fields: [
    { _id: "q1", type: "radio", permission: "respondent", points: 5, options, correctAnswer: extra.key ?? options[0] },
    { _id: "q2", type: "multiSelect", permission: "respondent", points: 5, options: ["가", "나", "다"], correctAnswer: ["가", "나"] },
  ],
});

/** 번호를 보내지 않은 저장(옛 화면, 도구)의 고침 */
const optionRenames = (before, edited) => settleOptions(before, edited.fields).renames;

const fakeRows = (rows) => ({
  rows,
  find(query) {
    const hit = rows.filter((row) => !query.$or || query.$or.some((cond) => Object.entries(cond).every(([key, { $in }]) => [row.data[key.slice(5)]].flat().some((v) => $in.includes(v)))));
    return { select: () => ({ lean: async () => hit.map((row) => ({ ...row, data: { ...row.data } })) }) };
  },
  async bulkWrite(ops) {
    for (const { updateOne } of ops) {
      const row = rows.find((one) => one._id === updateOne.filter._id);
      for (const [key, value] of Object.entries(updateOne.update.$set)) row.data[key.slice(5)] = value;
    }
  },
});

test("같은 자리의 보기 글만 바뀐 것을 고침으로 본다", () => {
  const before = optionSnapshot(form(["서울특별시", "부산"]));
  expect([...optionRenames(before, form(["서울시", "부산"])).get("q1")]).toEqual([["서울특별시", "서울시"]]);
  expect(optionRenames(before, form(["부산", "서울특별시"])).size).toBe(0); // 자리만 바꿈
  expect(optionRenames(before, form(["서울특별시", "부산", "대구"])).size).toBe(0); // 보기 더함
});

test("보기 글을 고치면 낸 응답의 답도 바뀌고, 다시 채점해도 맞음 그대로다", async () => {
  const old = form(["서울특별시", "부산"]);
  const before = answerKeyBefore(old);
  const Rows = fakeRows([
    { _id: "r1", _submittedAt: new Date(), data: { q1: "서울특별시", q2: ["가", "나"], _quiz_score: 10, _quiz_total: 10 } },
    { _id: "r2", _submittedAt: new Date(), data: { q1: "부산", q2: ["다"], _quiz_score: 0, _quiz_total: 10 } },
  ]);
  const edited = form(["서울시", "부산"], { key: "서울시" });
  await syncAnswersAfterEdit(Rows, edited, before, optionRenames(before.options, edited));
  expect(Rows.rows[0].data.q1).toBe("서울시");
  expect(Rows.rows[0].data._quiz_score).toBe(10);
  expect(Rows.rows[1].data.q1).toBe("부산");
});

test("다중선택 답의 고친 보기도 바꾼다", async () => {
  const before = optionSnapshot(form(["서울", "부산"]));
  const after = form(["서울", "부산"]);
  after.fields[1].options = ["가", "나나", "다"];
  const Rows = fakeRows([{ _id: "r1", data: { q2: ["가", "나"] } }]);
  expect(await renameAnswers(Rows, after, optionRenames(before, after))).toBe(1);
  expect(Rows.rows[0].data.q2).toEqual(["가", "나나"]);
});

test("보기를 고치면서 하나 더해도 고침으로 본다, 지운 틈은 짓지 않는다(#2676)", () => {
  const before = optionSnapshot(form(["서울", "부산", "대구"]));
  expect([...optionRenames(before, form(["서울", "부산시", "울산", "대구"])).get("q1")]).toEqual([["부산", "부산시"]]);
  expect([...optionRenames(before, form(["서울", "부산", "대구시", "울산"])).get("q1")]).toEqual([["대구", "대구시"]]);
  expect(optionRenames(before, form(["서울", "부산시"])).size).toBe(0); // 둘이 하나로: 지움이 섞여 짓지 않음
});

const when = (value, extra = {}) => ({ _id: "why", type: "text", displayCondition: { enabled: true, conditions: [{ fieldId: "q1", operator: "equals", value, ...extra }] } });
const conditionOf = (fields) => fields.find((f) => f._id === "why").displayCondition.conditions[0];

test("다른 문항의 표시 조건도 새 보기 글을 따라가고 번호를 갖는다(#2676)", () => {
  const before = optionSnapshot(form(["서울특별시", "부산"]));
  const { fields } = settleOptions(before, [...form(["서울시", "부산"]).fields, when("서울특별시")]);
  expect(conditionOf(fields)).toMatchObject({ value: "서울시", optionId: "o1" });
  expect(fields[0]).toMatchObject({ optionIds: ["o1", "o2"], correctAnswer: "서울시" });
});

describe("보기 번호를 보낸 저장(#2676)", () => {
  const q = (options, optionIds) => ({ _id: "q1", type: "radio", options, optionIds });
  const settle = (old, now, ...more) => settleOptions(optionSnapshot({ fields: [old] }), [now, ...more], { sentIds: true });
  const pairs = (out) => [...(out.renames.get("q1") || [])];

  test("글로는 알 수 없는 고침도 안다: 밀어 고치기, 고치며 지우기, 자리 바꾸며 고치기", () => {
    const old = q(["1교시", "2교시"], ["a", "b"]);
    expect(pairs(settle(old, q(["2교시", "3교시"], ["a", "b"])))).toEqual([["1교시", "2교시"], ["2교시", "3교시"]]);
    expect(pairs(settle(old, q(["둘째"], ["b"])))).toEqual([["2교시", "둘째"]]);
    expect(pairs(settle(old, q(["2교시", "첫째"], ["b", "a"])))).toEqual([["1교시", "첫째"]]);
    expect(pairs(settle(old, q(["2교시", "1교시"], ["b", "a"])))).toEqual([]);
  });

  test("지우고 새로 더한 것을 고침으로 보지 않는다", () => {
    expect(pairs(settle(q(["가", "나"], ["a", "b"]), q(["가", "다"], ["a", "c"])))).toEqual([]);
  });

  test("번호가 없던 옛 양식은 자리 번호로 잇는다", () => {
    expect(pairs(settle({ _id: "q1", options: ["가", "나"] }, q(["가", "라", "나나"], ["o1", "new", "o2"])))).toEqual([["나", "나나"]]);
  });

  test("이어서 다시 저장할 때 조건이 옛 글로 와도 번호를 따라 지금 글이 된다", () => {
    const now = q(["서울시", "부산"], ["a", "b"]);
    expect(conditionOf(settle(now, now, when("서울특별시", { optionId: "a" })).fields)).toMatchObject({ value: "서울시", optionId: "a" });
    expect(conditionOf(settle(now, now, when("부산")).fields)).toMatchObject({ value: "부산", optionId: "b" });
    expect(conditionOf(settle(now, now, when("없는 글", { optionId: "zz" })).fields)).not.toHaveProperty("optionId");
  });

  test("번호가 맞지 않거나 보냈다는 표시가 없으면 글로 짝을 짓는다", () => {
    const old = q(["가", "나", "다"], ["a", "b", "c"]);
    expect(pairs(settle(old, q(["가", "나나", "다"], ["a", "a", "c"])))).toEqual([["나", "나나"]]);
    // 옛 화면이 받은 번호를 그대로 돌려보냄: 「가」를 지우고 「라」를 더함
    const out = settleOptions(optionSnapshot({ fields: [old] }), [q(["나", "다", "라"], ["a", "b", "c"])]);
    expect(out.renames.size).toBe(0);
    expect(out.fields[0].optionIds.slice(0, 2)).toEqual(["b", "c"]);
  });
});
