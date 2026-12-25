import type { TAltFormField } from "types/altForm";
import { insertOptions, linkCondition, removeOptionAt, renameOption, withOptionIds } from "./optionIds";
import { isOpenSlot } from "./preRegOptions";

if (typeof globalThis.crypto?.randomUUID !== "function") {
  let seq = 0;
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: { randomUUID: () => `id-${(seq += 1)}` } });
}

const field = (extra: Partial<TAltFormField>) => ({ label: "", type: "radio", permission: "respondent", visibleToRespondent: false, required: false, order: 0, ...extra } as TAltFormField);
const form = () =>
  withOptionIds([
    field({ _id: "q1", options: ["서울특별시", "부산"], correctAnswer: "서울특별시" }),
    field({ _id: "why", type: "text", displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: "q1", operator: "equals", value: "서울특별시" }] } }),
  ]);

test("번호가 없는 옛 양식은 자리 번호를 받고, 조건은 고른 보기의 번호를 갖는다", () => {
  const [q1, why] = form();
  expect(q1.optionIds).toEqual(["o1", "o2"]);
  expect(why.displayCondition?.conditions[0].optionId).toBe("o1");
});

test("보기 글을 고치면 정답과 조건이 따라가고 번호는 그대로다(#2676)", () => {
  const [q1, why] = renameOption(form(), 0, 0, "서울시");
  expect(q1).toMatchObject({ options: ["서울시", "부산"], optionIds: ["o1", "o2"], correctAnswer: "서울시" });
  expect(why.displayCondition?.conditions[0]).toMatchObject({ value: "서울시", optionId: "o1" });
});

test("더한 보기는 새 번호를 받고, 지우면 그 번호만 빠진다", () => {
  const added = insertOptions(form()[0], 1, ["대구", "광주"]);
  expect(added.options).toEqual(["서울특별시", "대구", "광주", "부산"]);
  expect([added.optionIds?.[0], added.optionIds?.[3]]).toEqual(["o1", "o2"]);
  expect(new Set(added.optionIds).size).toBe(4);
  expect(removeOptionAt(form()[0], 0)).toMatchObject({ options: ["부산"], optionIds: ["o2"], correctAnswer: undefined });
});

test("조건 값이 보기가 아니면 번호를 뗀다", () => {
  expect(linkCondition({ fieldId: "q1", operator: "contains", value: "서울", optionId: "o1" }, form()[0])).not.toHaveProperty("optionId");
});

test("「사전 등록」의 응답자 없는 줄만 빈 자리다(#2624)", () => {
  const of = (mode: "free" | "preRegistration") => ({ fields: [field({ _id: "d", duplicateCheck: { enabled: true, mode, allowedCount: 1 } })] });
  expect(isOpenSlot(of("preRegistration"), {})).toBe(true);
  expect(isOpenSlot(of("preRegistration"), { _respondent: "u1" })).toBe(false);
  expect(isOpenSlot(of("free"), {})).toBe(false);
});
