import { responseEditRule } from "../lib/responseEditRule.js";

const now = new Date("2026-12-16T06:00:00Z");

describe("responseEditRule (#1159 37R ⑤)", () => {
  it("응답 수정이 꺼져 있으면 고칠 수 없다고 단정한다", () => {
    const rule = responseEditRule({ settings: { allowResubmit: false } }, now);
    expect(rule.canEdit).toBe(false);
    expect(rule.line).toContain("고칠 수 없습니다");
    expect(rule.line).toContain("응답 수정이 꺼짐");
  });

  it("허용이고 마감 전이면 고칠 수 있다", () => {
    const rule = responseEditRule({ settings: { allowResubmit: true, closeAt: "2027-01-02T09:00:00Z" } }, now);
    expect(rule.canEdit).toBe(true);
    expect(rule.line).toContain("고칠 수 있습니다");
    expect(rule.line).toContain("마감 2027년 1월 2일");
  });

  it("허용이어도 마감이 지나면 고칠 수 없다", () => {
    const rule = responseEditRule({ settings: { allowResubmit: true, closeAt: "2026-12-15T09:00:00Z" } }, now);
    expect(rule.canEdit).toBe(false);
    expect(rule.line).toContain("마감이 지남");
  });

  it("설정이 없으면 꺼짐으로 본다(모델 기본값과 같음)", () => {
    expect(responseEditRule({}, now).canEdit).toBe(false);
  });
});
