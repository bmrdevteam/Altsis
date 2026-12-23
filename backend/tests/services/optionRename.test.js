import { optionRenames, optionSnapshot, renameAnswers } from "../../src/services/optionRename.js";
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
  await syncAnswersAfterEdit(Rows, edited, before);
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

test("다른 문항의 표시 조건도 새 보기 글을 따라간다(#2676)", async () => {
  const { renameConditions } = await import("../../src/services/optionRename.js");
  const old = form(["서울특별시", "부산"]);
  const before = answerKeyBefore(old);
  const now = form(["서울시", "부산"]);
  now.fields.push({ _id: "why", type: "text", displayCondition: { enabled: true, conditions: [{ fieldId: "q1", operator: "equals", value: "서울특별시" }, { fieldId: "q2", operator: "equals", value: "가" }] } });
  let saved = 0;
  now.markModified = () => {};
  now.save = async () => { saved += 1; };
  await syncAnswersAfterEdit(fakeRows([]), now, before);
  expect(now.fields[2].displayCondition.conditions.map((c) => c.value)).toEqual(["서울시", "가"]);
  expect(saved).toBe(1);
  expect(renameConditions(now, optionRenames(before.options, now))).toBe(0); // 이미 바뀜
});
