import { examEndsAt, examTimeOver, isExamForm, leaveReport, nextLeaves, settleExamSettings } from "../../src/services/quizExamRules.js";
import { formForViewer, quizReveal } from "../../src/services/quizReveal.js";

const at = (text) => new Date(`2026-12-29T${text}Z`);
const exam = (over = {}, settings = {}) => ({ settings: { quizMode: true, quizSettings: { exam: { enabled: true, minutes: 40, ...over } }, ...settings }, fields: [{ _id: "q", correctAnswer: "가" }] });

describe("시험 시간", () => {
  const attempt = { startedAt: at("01:00:00") };
  test("시작한 때부터 정한 시간이고, 더 준 시간을 더한다", () => {
    expect(examEndsAt(exam(), attempt)).toEqual(at("01:40:00"));
    expect(examEndsAt(exam(), { ...attempt, extraMinutes: 10 })).toEqual(at("01:50:00"));
  });
  test("마감이 먼저면 마감에 끝나고, 더 준 시간은 마감에도 더한다", () => {
    const form = exam({}, { closeAt: at("01:20:00") });
    expect(examEndsAt(form, attempt)).toEqual(at("01:20:00"));
    expect(examEndsAt(form, { ...attempt, extraMinutes: 10 })).toEqual(at("01:30:00"));
  });
  test("시간 제한도 마감도 없으면 끝나지 않는다", () => {
    expect(examEndsAt(exam({ minutes: 0 }), attempt)).toBeNull();
    expect(examTimeOver(exam({ minutes: 0 }), attempt, at("23:00:00"))).toBe(false);
  });
  test("끝난 뒤 10초까지는 늦게 온 답을 받는다", () => {
    expect(examTimeOver(exam(), attempt, at("01:40:09"))).toBe(false);
    expect(examTimeOver(exam(), attempt, at("01:40:11"))).toBe(true);
  });
});

describe("시험 설정", () => {
  test("시험이면 한 번만 내고, 남의 응답은 보지 않는다", () => {
    const { settings } = exam({ minutes: "40.7" }, { allowResubmit: true, allowMultipleResponses: true, shareResponses: true });
    expect(settleExamSettings(settings, [])).toBeNull();
    expect(settings).toMatchObject({ allowResubmit: false, allowMultipleResponses: false, shareResponses: false });
    expect(settings.quizSettings.exam.minutes).toBe(40);
  });
  test("결재나 예약 문항과는 함께 쓰지 않는다", () => {
    expect(settleExamSettings(exam().settings, [{ type: "approval" }]).code).toBe("EXAM_FIELD_CLASH");
    expect(settleExamSettings(exam().settings, [{ type: "radio", duplicateCheck: { enabled: true } }]).code).toBe("EXAM_FIELD_CLASH");
  });
  test("시험을 끈 퀴즈의 설정은 건드리지 않는다", () => {
    const { settings } = exam({ enabled: false }, { allowResubmit: true });
    expect(settleExamSettings(settings, [{ type: "approval" }])).toBeNull();
    expect(settings.allowResubmit).toBe(true);
    expect(isExamForm({ settings })).toBe(false);
  });
});

describe("화면 벗어남", () => {
  test("나간 때와 돌아온 때를 적고, 1초가 안 되면 남기지 않는다", () => {
    let leaves = nextLeaves([], true, at("01:10:00"));
    leaves = nextLeaves(leaves, true, at("01:10:05")); // 두 번 알려도 한 줄
    leaves = nextLeaves(leaves, false, at("01:10:52"));
    expect(leaveReport({ leaves })).toEqual([{ at: at("01:10:00"), seconds: 52 }]);
    leaves = nextLeaves(nextLeaves(leaves, true, at("01:20:00.000")), false, at("01:20:00.400"));
    expect(leaves).toHaveLength(1);
  });
  test("돌아오지 않고 끝났으면 낸 때까지 센다", () => {
    expect(leaveReport({ leaves: [{ at: at("01:39:00") }], submittedAt: at("01:40:00") })).toEqual([{ at: at("01:39:00"), seconds: 60 }]);
  });
});

describe("문항과 점수를 보내는 때", () => {
  test("시작하기 전에는 문항을 보내지 않고, 시작하면 정답만 뺀다", () => {
    expect(formForViewer(exam(), {}).fields).toEqual([]);
    expect(formForViewer(exam(), { examOpen: true }).fields).toEqual([{ _id: "q" }]);
    expect(formForViewer(exam(), { canSeeFull: true }).fields).toHaveLength(1);
  });
  test("「채점 후」 점수는 직접 채점이 남으면 보내지 않는다", () => {
    const form = { settings: { quizMode: true, quizSettings: { scoreReveal: "afterGrading", answerReveal: "never" } } };
    expect(quizReveal(form, { submitted: true, graded: false }).score).toBe(false);
    expect(quizReveal(form, { submitted: true, graded: true }).score).toBe(true);
  });
});
