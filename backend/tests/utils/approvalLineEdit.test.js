import {
  applyApprovalLineEdit,
  sanitizeLineEdits,
} from "../../src/utils/approvalLineEdit.js";
import { applyApprovalAction } from "../../src/utils/approvalLine.js";

const person = (userId, userName = userId) => ({ user: `oid-${userId}`, userId, userName });
const field = { _id: "approval", type: "approval" };
const candidates = new Map(
  ["kim", "lee", "park", "choi"].map((id) => [id, person(id, `${id} 선생님`)])
);

const step = (order, approver, status, extra = {}) => ({
  order,
  label: `${order + 1}차 승인`,
  mode: "pick",
  approver,
  status,
  ...extra,
});

/** 1단계는 승인됨, 2단계(kim)가 지금 차례, 3단계 lee, 4단계 고정 principal */
const valueAtKim = () => ({
  version: 2,
  currentStep: 1,
  overallStatus: "pending",
  status: "pending",
  approver: person("kim"),
  currentApproverUserId: "kim",
  circulation: [],
  steps: [
    step(0, person("jo"), "approved", { actedAt: "2026-12-01T00:00:00.000Z" }),
    step(1, person("kim"), "pending"),
    step(2, person("lee"), "waiting"),
    step(3, person("principal"), "waiting", { mode: "fixed", label: "교장 결재" }),
  ],
});

describe("applyApprovalLineEdit", () => {
  test("고치기 칸을 연 뒤 결재 단계가 바뀌었으면 낡은 칸은 받지 않는다(#2663)", () => {
    const stale = applyApprovalLineEdit(valueAtKim(), field, "kim", [{ fromIndex: 3 }], candidates, 2);
    expect(stale).toMatchObject({ ok: false, stale: true });
    expect(applyApprovalLineEdit(valueAtKim(), field, "kim", [{ fromIndex: 3 }], candidates, 1).ok).toBe(true);
  });
  test("current approver adds an approver before the fixed step and drops a pick step", () => {
    const result = applyApprovalLineEdit(
      valueAtKim(),
      field,
      "kim",
      [{ approver: { userId: "park", userName: "가짜 이름" } }, { fromIndex: 3 }],
      candidates
    );
    expect(result.ok).toBe(true);
    expect(result.changed).toBe(true);
    const steps = result.value.steps;
    expect(steps.map((s) => s.approver.userId)).toEqual(["jo", "kim", "park", "principal"]);
    // 이름은 서버 후보에서 가져온다
    expect(steps[2]).toMatchObject({
      order: 2,
      label: "3차 승인",
      mode: "pick",
      status: "waiting",
      approver: { userId: "park", userName: "park 선생님" },
    });
    // 양식이 붙인 이름은 그대로 둔다
    expect(steps[3]).toMatchObject({ order: 3, label: "교장 결재", mode: "fixed" });
    // 지난 단계와 지금 단계는 그대로
    expect(steps[0]).toEqual(valueAtKim().steps[0]);
    expect(result.value.currentStep).toBe(1);
    expect(result.value.currentApproverUserId).toBe("kim");
    expect(result.added).toEqual([{ userId: "park", userName: "park 선생님" }]);
    expect(result.removed).toEqual([{ userId: "lee", userName: "lee" }]);
    expect(result.value.lineEdits).toHaveLength(1);
    expect(result.value.lineEdits[0]).toMatchObject({
      userId: "kim",
      stepIndex: 1,
      added: [{ userId: "park" }],
      removed: [{ userId: "lee" }],
    });
  });

  test("only the current approver may edit", () => {
    for (const userId of ["jo", "lee", "principal", "someone"]) {
      expect(
        applyApprovalLineEdit(valueAtKim(), field, userId, [{ fromIndex: 3 }], candidates)
      ).toMatchObject({ ok: false, message: "현재 결재 권한이 없습니다." });
    }
    const finished = { ...valueAtKim(), overallStatus: "approved", status: "approved" };
    expect(
      applyApprovalLineEdit(finished, field, "kim", [{ fromIndex: 3 }], candidates).ok
    ).toBe(false);
  });

  test("fixed steps cannot be dropped or reordered", () => {
    const value = valueAtKim();
    value.steps[2] = { ...value.steps[2], mode: "fixed" };
    const message = "양식에서 정한 승인자는 빼거나 순서를 바꿀 수 없습니다.";
    expect(applyApprovalLineEdit(value, field, "kim", [{ fromIndex: 3 }], candidates)).toMatchObject({
      ok: false,
      message,
    });
    expect(
      applyApprovalLineEdit(value, field, "kim", [{ fromIndex: 3 }, { fromIndex: 2 }], candidates)
    ).toMatchObject({ ok: false, message });
    // 고정 단계 사이로 새 사람을 넣는 것은 된다
    const inserted = applyApprovalLineEdit(
      value,
      field,
      "kim",
      [{ fromIndex: 2 }, { approver: { userId: "choi" } }, { fromIndex: 3 }],
      candidates
    );
    expect(inserted.ok).toBe(true);
    expect(inserted.value.steps.map((s) => s.approver.userId)).toEqual([
      "jo",
      "kim",
      "lee",
      "choi",
      "principal",
    ]);
  });

  test("rejects non-candidates, past or repeated steps and bad payloads", () => {
    const value = valueAtKim();
    expect(
      applyApprovalLineEdit(value, field, "kim", [{ approver: { userId: "outsider" } }, { fromIndex: 3 }], candidates)
    ).toMatchObject({ ok: false, message: "지정할 수 없는 승인자가 있습니다." });
    for (const bad of [[{ fromIndex: 0 }], [{ fromIndex: 1 }], [{ fromIndex: 9 }], [{ fromIndex: 3 }, { fromIndex: 3 }]]) {
      expect(applyApprovalLineEdit(value, field, "kim", bad, candidates)).toMatchObject({
        ok: false,
        message: "결재선을 확인할 수 없습니다.",
      });
    }
    expect(applyApprovalLineEdit(value, field, "kim", "x", candidates).ok).toBe(false);
    const tooMany = Array.from({ length: 49 }, () => ({ approver: { userId: "park" } }));
    expect(applyApprovalLineEdit(value, field, "kim", tooMany, candidates)).toMatchObject({
      ok: false,
      message: "결재선은 50단계까지 지정할 수 있습니다.",
    });
  });

  test("unchanged request reports no change and keeps the value", () => {
    const value = valueAtKim();
    const result = applyApprovalLineEdit(value, field, "kim", [{ fromIndex: 2 }, { fromIndex: 3 }], candidates);
    expect(result).toMatchObject({ ok: true, changed: false });
    expect(result.value.steps).toEqual(value.steps);
  });

  test("removing every later pick step lets the current approval finish the line", () => {
    const value = valueAtKim();
    value.steps = value.steps.slice(0, 3);
    const edited = applyApprovalLineEdit(value, field, "kim", [], candidates);
    expect(edited.ok).toBe(true);
    expect(edited.value.steps).toHaveLength(2);
    const approved = applyApprovalAction(edited.value, field, "kim", "approved", "");
    expect(approved.finished).toBe(true);
    expect(approved.value.overallStatus).toBe("approved");
    // 수정 기록은 다음 결재 뒤에도 남는다
    expect(approved.value.lineEdits).toHaveLength(1);
  });

  test("next approval moves to the added approver", () => {
    const edited = applyApprovalLineEdit(
      valueAtKim(),
      field,
      "kim",
      [{ approver: { userId: "choi" } }, { fromIndex: 2 }, { fromIndex: 3 }],
      candidates
    );
    const approved = applyApprovalAction(edited.value, field, "kim", "approved", "");
    expect(approved.nextApprover.userId).toBe("choi");
    expect(approved.value.currentStep).toBe(2);
    expect(approved.value.steps[3]).toMatchObject({ label: "4차 승인", approver: { userId: "lee" } });
  });
});

describe("순서로 붙은 단계 이름의 두 꼴(한국어·영어 화면)", () => {
  const { readFileSync } = require("fs");
  const { join } = require("path");
  const { isAutoStepLabel } = require("../../src/utils/approvalLineEdit.js");
  const { autoStepLabel, autoStepTemplate, parseAutoStepLabel } = require("../../src/utils/autoStepLabel.js");
  const stepDefault = (locale) =>
    JSON.parse(readFileSync(join(process.cwd(), `../frontend/src/i18n/locales/${locale}/forms.json`), "utf8")).builder.approval.stepDefault;

  test("서버가 아는 꼴이 프런트 사전(forms:builder.approval.stepDefault)과 같은 글자다", () => {
    expect(autoStepTemplate("ko")).toBe(stepDefault("ko"));
    expect(autoStepTemplate("en")).toBe(stepDefault("en"));
  });

  test("두 꼴을 알아보고, 지은 이름은 알아보지 않는다", () => {
    expect(parseAutoStepLabel("3차 승인")).toEqual({ n: "3", form: "ko" });
    expect(parseAutoStepLabel("Approval step 12")).toEqual({ n: "12", form: "en" });
    for (const label of ["", null, undefined, 3, "차 승인", "3차", "3 차 승인", "교장 결재", "Approval step", "Approval step x", "approval step 2", "Approval step 2 ", "2"]) {
      expect(isAutoStepLabel(label)).toBe(false);
    }
    expect(autoStepLabel(4)).toBe("4차 승인");
    expect(autoStepLabel(4, "en")).toBe("Approval step 4");
  });

  const englishLine = () => {
    const value = valueAtKim();
    value.steps = [
      ...value.steps.slice(0, 3).map((s, i) => ({ ...s, label: `Approval step ${i + 1}` })),
      step(3, person("choi"), "waiting", { label: "Approval step 4" }),
      step(4, person("principal"), "waiting", { mode: "fixed", label: "교장 결재" }),
    ];
    return value;
  };

  test("영어 꼴로 저장된 결재선은 영어 꼴로 번호를 다시 붙인다", () => {
    // lee(3단계)를 빼고 choi를 당기고, 새 승인자 park을 넣는다.
    const result = applyApprovalLineEdit(
      englishLine(),
      field,
      "kim",
      [{ fromIndex: 3 }, { approver: { userId: "park" } }, { fromIndex: 4 }],
      candidates
    );
    expect(result.ok).toBe(true);
    expect(result.value.steps.map((s) => s.label)).toEqual([
      "Approval step 1",
      "Approval step 2",
      "Approval step 3",
      "Approval step 4",
      "교장 결재",
    ]);
    expect(result.value.steps.map((s) => s.approver.userId)).toEqual(["jo", "kim", "choi", "park", "principal"]);
  });

  test("한국어 꼴 결재선은 전과 같고, 섞인 결재선은 단계마다 제 꼴을 지킨다", () => {
    const korean = applyApprovalLineEdit(valueAtKim(), field, "kim", [{ approver: { userId: "park" } }, { fromIndex: 2 }, { fromIndex: 3 }], candidates);
    expect(korean.value.steps.map((s) => s.label)).toEqual(["1차 승인", "2차 승인", "3차 승인", "4차 승인", "교장 결재"]);
    const mixed = valueAtKim();
    mixed.steps[2] = { ...mixed.steps[2], label: "Approval step 3" };
    mixed.steps.splice(3, 0, step(3, person("choi"), "waiting"));
    mixed.steps[4] = { ...mixed.steps[4], order: 4 };
    const swapped = applyApprovalLineEdit(mixed, field, "kim", [{ fromIndex: 3 }, { fromIndex: 2 }, { fromIndex: 4 }], candidates);
    expect(swapped.value.steps.map((s) => s.label)).toEqual(["1차 승인", "2차 승인", "3차 승인", "Approval step 4", "교장 결재"]);
  });
});

describe("sanitizeLineEdits", () => {
  test("keeps the latest entries in a fixed shape", () => {
    const raw = Array.from({ length: 25 }, (_, i) => ({
      userId: `u${i}`,
      userName: "이름",
      stepIndex: i,
      added: [{ userId: "a", userName: "A", extra: "x" }],
      removed: "bad",
      editedAt: "2026-12-16T00:00:00.000Z",
      junk: true,
    }));
    const out = sanitizeLineEdits(raw);
    expect(out).toHaveLength(20);
    expect(out[0]).toEqual({
      userId: "u5",
      userName: "이름",
      stepIndex: 5,
      added: [{ userId: "a", userName: "A" }],
      removed: [],
      editedAt: "2026-12-16T00:00:00.000Z",
    });
    expect(sanitizeLineEdits(null)).toEqual([]);
  });
});
