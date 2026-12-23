import { counterLimitOf } from "../../src/services/formCounterFull.js";

test("가장 작은 카운터 정원을 쓴다(#2625)", () => {
  expect(counterLimitOf({ fields: [{ type: "counter", validation: { maxCount: 3 } }, { type: "counter", validation: { maxCount: 1 } }] })).toBe(1);
  expect(counterLimitOf({ fields: [{ type: "text" }] })).toBeNull();
});

import { canRespondForm, syncWeekdayRequiredCount } from "../../src/services/altForms.js";

describe("직접 입력 활동 (#2635)", () => {
  test("응답에만 쓰는 설정을 끈다", () => {
    const settings = { directInputMode: true, requiredMode: true, allowMultipleResponses: true, allowResubmit: true };
    syncWeekdayRequiredCount(settings);
    expect(settings).toMatchObject({ requiredMode: false, allowMultipleResponses: false, allowResubmit: false });
  });
  test("응답을 받지 않는다", () => {
    const form = { settings: { directInputMode: true }, isDraft: false, members: [], fields: [] };
    const user = { _id: "u", auth: "admin" };
    const check = canRespondForm(form, { members: [] }, user);
    expect(check.allowed).toBe(false);
  });
});
