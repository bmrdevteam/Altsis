/** 신청 방식: 저장된 옛 설정이 그대로 읽히고, 고치지 않은 문항은 바뀌지 않는다. */
import type { TAltFormField } from "types/altForm";
import { applySignupRule, guardAfterTypeChange, signupCandidates, signupRuleOf, switchSignupMode } from "./signupRule";

const f = (_id: string, type: TAltFormField["type"], duplicateCheck?: TAltFormField["duplicateCheck"], over = {}): TAltFormField =>
  ({ _id, label: _id, type, permission: "respondent", required: false, order: 0, duplicateCheck, ...over }) as TAltFormField;
const dc = (mode: "free" | "preRegistration", allowedCount = 1, enabled = true) => ({ enabled, mode, allowedCount });

describe("옛 설정 읽기", () => {
  test("자유는 문항 수로 선착순과 자리 예약이 갈린다", () => {
    expect(signupRuleOf([f("a", "radio", dc("free", 20)), f("b", "text")])).toEqual({ mode: "firstCome", fieldIds: ["a"], limit: 20 });
    expect(signupRuleOf([f("d", "multiDate", dc("free")), f("r", "select", dc("free"))])).toEqual({ mode: "reserve", fieldIds: ["d", "r"], limit: 1 });
  });
  test("사전 등록은 문항이 몇이든 정한 자리다", () => {
    expect(signupRuleOf([f("s", "select", dc("preRegistration", 2))])).toEqual({ mode: "slots", fieldIds: ["s"], limit: 2 });
  });
  test("문항마다 다르면 서버가 쓰는 첫 문항의 값을 보인다", () => {
    const fields = [f("d", "date", dc("free", 3)), f("r", "select", dc("preRegistration", 9))];
    expect(signupRuleOf(fields)).toEqual({ mode: "reserve", fieldIds: ["d", "r"], limit: 3 });
  });
  test("꺼 둔 설정과 설정 없는 문항은 제한 없음이다", () => {
    expect(signupRuleOf([f("a", "radio", dc("free", 5, false)), f("b", "text")]).mode).toBe("none");
  });
});

describe("규칙 적기", () => {
  test("읽은 규칙을 그대로 다시 적으면 저장 값이 같다", () => {
    const fields = [f("d", "multiDate", dc("free", 4)), f("t", "text"), f("r", "select", dc("free", 4))];
    expect(applySignupRule(fields, signupRuleOf(fields))).toEqual(fields);
  });
  test("묶이지 않은 문항은 같은 객체로 남고, 풀린 문항은 꺼지기만 한다", () => {
    const fields = [f("a", "radio", dc("free", 7)), f("b", "text")];
    const next = applySignupRule(fields, { mode: "none", fieldIds: [], limit: 7 });
    expect(next[1]).toBe(fields[1]);
    expect(next[0].duplicateCheck).toEqual(dc("free", 7, false));
  });
  test("기본 템플릿 「기자재 신청」: 자리 예약으로 읽히고 다시 적어도 그대로다", () => {
    const fields = [
      f("학년", "select"), f("날짜", "multiDate", dc("free")), f("교시", "multiSelect", dc("free")), f("기자재", "select", dc("free")),
      f("담당 교사", "approval"), f("사용 목적", "select"), f("사용 계획", "textarea"),
    ];
    const rule = signupRuleOf(fields);
    expect(rule).toEqual({ mode: "reserve", fieldIds: ["날짜", "교시", "기자재"], limit: 1 });
    expect(applySignupRule(fields, rule)).toEqual(fields);
  });
  test("수가 비거나 0이면 1로 적는다", () => {
    const [field] = applySignupRule([f("a", "radio")], { mode: "firstCome", fieldIds: ["a"], limit: 0 });
    expect(field.duplicateCheck).toEqual(dc("free", 1));
  });
});

describe("방식 바꾸기", () => {
  const fields = [f("grade", "select"), f("d", "multiDate"), f("r", "radio"), f("memo", "textarea"), f("ok", "approval", undefined, { permission: "owner" })];
  const none = signupRuleOf(fields);
  test("처음 고르면 설정을 연 문항과, 갈래가 다른 문항을 묶어 둔다", () => {
    expect(switchSignupMode(fields, none, "firstCome", "r").fieldIds).toEqual(["r"]);
    expect(switchSignupMode(fields, none, "reserve", "r").fieldIds).toEqual(["r", "d"]);
    expect(switchSignupMode(fields, none, "reserve", "d").fieldIds).toEqual(["d", "grade"]);
  });
  test("자리 예약에서 선착순으로 가면 설정을 연 문항만 남는다", () => {
    expect(switchSignupMode(fields, { mode: "reserve", fieldIds: ["d", "r"], limit: 2 }, "firstCome", "r")).toEqual({ mode: "firstCome", fieldIds: ["r"], limit: 2 });
  });
  test("자리 예약과 정한 자리 사이에서는 묶음이 그대로다", () => {
    expect(switchSignupMode(fields, { mode: "reserve", fieldIds: ["d", "r"], limit: 2 }, "slots", "d").fieldIds).toEqual(["d", "r"]);
  });
  test("장문과 관리자 문항은 묶을 수 없다", () => {
    expect(signupCandidates(fields, none).map((field) => field._id)).toEqual(["grade", "d", "r"]);
    expect(guardAfterTypeChange(f("a", "radio", dc("free")), "content")).toBeUndefined();
    expect(guardAfterTypeChange(f("a", "radio", dc("free")), "select")).toEqual(dc("free"));
  });
});
