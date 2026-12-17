import { activityInsteadOfMiss } from "../lib/activityTarget.js";
import { ADMIN_FORM_LIST_HEAD, adminFormElsewhere, adminFormSettingMiss } from "../lib/adminForms.js";
import { keepsQuestions } from "../../skills/screenDraft.js";

const SCREEN = "a".repeat(24);
const QUIZ = { form: { _id: "b".repeat(24), title: "[피클 시험] 46R 퀴즈" } };
const VOTE = { form: { _id: SCREEN, title: "[피클 시험] 46R 투표" } };

const finder = (table) => async (_ctx, text) => table[text] || [];

// #1222 46R ①: 퀴즈의 설명·마감 한 요청에서 마감 카드가 연 화면의 투표를 겨냥했다.
describe("이름으로 못 찾은 활동 대신 정하기(#1222 46R)", () => {
  test("사용자가 따옴표로 부른 이름으로 다시 찾는다", async () => {
    const ctx = { userMessage: "'[피클 시험] 46R 퀴즈'의 설명을 '새 설명'으로 바꾸고 마감을 12월 20일로", pageContext: { formId: SCREEN } };
    const out = await activityInsteadOfMiss(ctx, "46R 퀴즈의", finder({ "[피클 시험] 46R 퀴즈": [QUIZ], [SCREEN]: [VOTE] }));
    expect(out.rows).toEqual([QUIZ]);
    expect(out.note).toContain("사용자가 부른");
  });

  test("부른 이름이 화면 활동이 아니면 화면으로 대신 고르지 않는다", async () => {
    const ctx = { userMessage: "'[피클 시험] 46R 퀴즈'의 마감을 바꿔 줘", pageContext: { formId: SCREEN } };
    const out = await activityInsteadOfMiss(ctx, "퀴즈 활동", finder({ [SCREEN]: [VOTE] }));
    expect(out.rows).toEqual([]);
  });

  test("따옴표 이름이 없으면 예전처럼 연 화면의 활동으로 정하고 밝힌다(#1447)", async () => {
    const ctx = { userMessage: "지금 연 활동 마감을 내일로", pageContext: { formId: SCREEN } };
    const out = await activityInsteadOfMiss(ctx, "설문 활동지", finder({ [SCREEN]: [VOTE] }));
    expect(out.rows).toEqual([VOTE]);
    expect(out.note).toContain("지금 연 화면의 활동");
  });

  test("부른 이름이 화면 활동 제목이면 화면으로 정한다", async () => {
    const ctx = { userMessage: "'46R 투표' 마감을 내일로", pageContext: { formId: SCREEN } };
    const out = await activityInsteadOfMiss(ctx, "투표", finder({ [SCREEN]: [VOTE] }));
    expect(out.rows).toEqual([VOTE]);
  });
});

// #1222 46R ④: 양식 목록 화면에서 「이 양식 마감」에 활동 이름을 주면 카드를 만들겠다고 약속했다.
describe("관리자 양식 목록 화면의 활동 설정(#1222 46R)", () => {
  const page = { pageType: "form-editor", chatSnapshot: { summary: `${ADMIN_FORM_LIST_HEAD}응답을 받지 않는 틀). 지금 탭: 전체`, items: [{ title: "시간표" }] } };
  test("가리키기만 하면 관리자 양식에는 마감이 없다고 알린다", () => {
    expect(adminFormSettingMiss(page, "")).toContain("공개·마감 같은 활동 설정이 없어");
  });
  test("활동 이름을 말했으면 막지 않는다", () => {
    expect(adminFormSettingMiss(page, "46R 퀴즈")).toBe("");
  });
});

// #1222 46R ③: 설명만 바꾼 활동 초안을 화면에 넣고 「바꿨습니다」로 답했다(저장 안 됨).
describe("문항은 그대로 두고 제목·설명만 바꾼 초안(#1222 46R)", () => {
  const fields = [{ _id: "f1", label: "이름", type: "input" }, { _id: "f2", label: "만족도", type: "radio", options: ["좋음", "보통"] }];
  const page = { writeMode: "refine", currentTitle: "퀴즈", currentDescription: "", currentFields: fields };
  test("설명만 바뀌면 참", () => {
    expect(keepsQuestions(page, { kind: "activity", title: "퀴즈", description: "46R 설명 점검", fields: fields.map(({ _id, ...rest }) => rest) })).toBe(true);
  });
  test("문항이 바뀌면 거짓", () => {
    expect(keepsQuestions(page, { kind: "activity", title: "퀴즈", description: "새 설명", fields: [fields[0]] })).toBe(false);
    expect(keepsQuestions(page, { kind: "activity", title: "퀴즈", description: "새 설명", fields: [fields[0], { ...fields[1], options: ["좋음"] }] })).toBe(false);
  });
  test("새로 만드는 초안이나 아무것도 안 바뀐 초안은 거짓", () => {
    expect(keepsQuestions({ ...page, writeMode: "create" }, { kind: "activity", title: "새", fields })).toBe(false);
    expect(keepsQuestions(page, { kind: "activity", title: "퀴즈", description: "", fields })).toBe(false);
  });
});

describe("관리자 양식 화면의 바로가기(#846 47R)", () => {
  const forms = [
    { _id: "o1", title: "[Muse 시험] 12월15일 양식", type: "timetable" },
    { _id: "o2", title: "[Muse 시험] 1248 양식 복사본", type: "timetable" },
    { _id: "w1", title: "주간 시간표", type: "timetable", updatedAt: new Date("2026-12-12T07:11:00Z") },
  ];
  const actx = {
    academyId: "acad",
    user: { _id: "u1", auth: "admin" },
    pageContext: { pageType: "form-editor", chatSnapshot: { summary: "관리자 양식 — 주간 시간표", items: [{ title: "주간 시간표", fields: { 유형: "시간표" } }] } },
    deps: { findAdminForms: async (name) => forms.filter((one) => one.title.includes(name)) },
  };

  test("양식 화면을 연 채 흔한 말로 부르면 그 말이 든 다른 양식이 아니라 연 양식의 바로가기를 준다", async () => {
    const out = await adminFormElsewhere(actx, "양식");
    expect(out.links.map((one) => one.path)).toEqual(["/admin/forms/w1"]);
    expect(out.summary).toContain("「주간 시간표」는 보드 활동 아니라 관리자 양식");
  });

  test("다른 양식의 이름과 똑같이 부르면 그 양식이다", async () => {
    const out = await adminFormElsewhere(actx, "[Muse 시험] 12월15일 양식");
    expect(out.links.map((one) => one.path)).toEqual(["/admin/forms/o1"]);
  });
});
