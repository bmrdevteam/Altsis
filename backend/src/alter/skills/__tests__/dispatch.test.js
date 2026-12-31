import { issueConfirmation, redeemConfirmation } from "../../core/confirmation.js";
import { planDispatch } from "../../policy/dispatchPlan.js";
import { actorFromAlterCtx } from "../../policy/skillGate.js";
import {
  dispatchTurn,
  redeemDispatch,
  registerConfirmationPort,
  missingContext,
  registerDispatchContext,
  registerDispatchExecutor,
  registerDispatchSaver,
  resetDispatchState,
} from "../dispatch.js";
import { getCapability } from "../catalog.js";
import { registerAuditPort } from "../auditPort.js";
import { issueCard } from "../confirmationStore.js";
import { dispatchSkillForMessage, matchDispatchIntent } from "../../routing/rules/intent.js";

const admin = actorFromAlterCtx({ user: { _id: "admin-1", auth: "admin" }, registration: { role: "teacher" } });
const teacher = actorFromAlterCtx({ user: { _id: "teacher-1", auth: "member" }, registration: { role: "teacher" } });
const student = actorFromAlterCtx({ user: { _id: "student-1", auth: "member" }, registration: { role: "student" } });
const owner = actorFromAlterCtx({ user: { _id: "owner-1", auth: "owner" }, registration: { role: "teacher" } });

const form = {
  id: "form-draft",
  title: "양식",
  kind: "draft",
  channel: "dispatch",
  costTier: "low",
  confirmation: "before_apply",
  studentAllowed: false,
  requiredRoles: ["owner", "admin", "manager"],
  requiredFlags: [],
};

const writeSkill = {
  ...form,
  id: "save-form",
  kind: "write",
  confirmation: "both",
  costTier: "high",
};


/** 예전 방식의 실행 전 제안 카드. 지금은 싼 초안에 새로 내지 않지만, 이미 나간 카드는 진행할 수 있다. */
const oldProposal = async (skillId = "form-draft", request = "시간표 양식을 만들어줘", actorId = "admin-1") => ({
  confirmation: await issueCard({
    academyId: "eval",
    ctx: { user: { _id: actorId } },
    skillId,
    stage: "propose",
    request,
    summary: "초안을 만들 수 있습니다. 진행할까요?",
    title: skillId,
    payload: { request, role: "admin" },
  }),
});

describe("dispatch confirmation", () => {
  beforeEach(() => resetDispatchState());

  test("a timetable request matches form-draft and ignores submission wording", () => {
    expect(matchDispatchIntent("시간표 양식을 만들어줘")).toBe("form-draft");
    // 「기록 양식」은 학생 기록 항목(manage_record_form)이라 인쇄 양식 초안으로 가로채지 않는다(#1159 49R).
    expect(matchDispatchIntent("새 기록 양식 '[피클 시험] 49R 기록'을 만들어 줘. 누적 항목, 칸 '내용'")).toBeNull();
    expect(matchDispatchIntent("막대 차트 그림을 만들어 줘")).toBe("generate_image");
    // 학교 데이터 차트는 모델이 숫자를 먼저 찾도록 바로 그림으로 넘기지 않는다.
    expect(matchDispatchIntent("학년별 학생 수를 보여 주는 막대 차트 그림을 만들어 줘")).toBeNull();
    expect(matchDispatchIntent("과목별 평균 점수 그래프 그려 줘")).toBeNull();
    expect(matchDispatchIntent("봄 소풍 일러스트 그려 줘")).toBe("generate_image");
    expect(matchDispatchIntent("학부모 상담 공지 초안 써줘")).toBe("document-draft");
    expect(matchDispatchIntent("미제출 양식이 있으면 알려줘")).toBeNull();
    expect(dispatchSkillForMessage("시간표 양식을 만들어줘", { id: "syllabus-draft" })).toBeNull();
  });

  test("활동 결과를 근거로 세특을 쓰라는 말은 새 활동 초안이 아니라 평가 초안이다", () => {
    expect(matchDispatchIntent("활동 결과로 세특 초안 써 줘")).toBe("evaluation-draft");
    expect(matchDispatchIntent("광합성 퀴즈 결과 바탕으로 2학년 과학 세특 써 줘")).toBe("evaluation-draft");
    expect(matchDispatchIntent("과제 기록을 근거로 멘토평가 작성해 줘")).toBe("evaluation-draft");
    // 새 활동을 만들라는 말은 그대로 활동 초안이다.
    expect(matchDispatchIntent("평가 활동 초안 만들어 줘")).toBe("activity-draft");
    expect(matchDispatchIntent("봉사활동 안내문 초안 써 줘.")).not.toBe("activity-draft"); // 활동이 아니라 글이다(142묶음)
    expect(matchDispatchIntent("이 활동 안내문 다듬어 줘")).toBe("activity-draft");
    expect(matchDispatchIntent("퀴즈 활동 초안 작성해 줘")).toBe("activity-draft");
    expect(matchDispatchIntent("활동 결과 채점해 줘")).toBe("assessment-grade");
  });

  test("실행기가 쓴 토큰을 결과에 싣는다(2026-12-12 재측정 eval-seteuk-draft: 토큰 0)", async () => {
    registerAuditPort(() => {});
    const tokenUsage = { promptTokens: 100, candidatesTokens: 20, thoughtsTokens: 0, totalTokens: 120 };
    registerDispatchExecutor("form-draft", async () => ({ text: "만들었습니다.", draft: { kind: "form", title: "시간표" }, tokenUsage }));
    const result = await dispatchTurn({
      skillId: "form-draft",
      request: "시간표 양식을 만들어줘",
      skillGate: { actor: admin, flags: {}, chip: null },
      ctx: { user: { _id: "admin-1", auth: "admin" }, academyId: "eval" },
    });
    expect(result.usage).toEqual(tokenUsage);
  });

  test("칩 없이도 싼 초안은 바로 만들고, 화면에 넣기 전 확인만 받는다(2026-12-11 실측: 미리보기 없는 제안 카드)", async () => {
    const seen = [];
    registerAuditPort((entry) => seen.push(entry));
    let ran = 0;
    registerDispatchExecutor("form-draft", async () => {
      ran += 1;
      return { text: "만들었습니다.", draft: { kind: "form", title: "시간표" } };
    });
    const result = await dispatchTurn({
      skillId: "form-draft",
      request: "시간표 양식을 만들어줘",
      skillGate: { actor: admin, flags: {}, chip: null },
      ctx: { user: { _id: "admin-1", auth: "admin" }, academyId: "eval" },
    });
    expect(ran).toBe(1);
    expect(result.executed).toBe(true);
    expect(result.draft.title).toBe("시간표");
    expect(result.confirmation.stage).toBe("before_apply");
    expect(result.text).not.toContain("진행할까요?");
    expect(seen.map((entry) => entry.decision)).toEqual(["execute"]);
    expect(seen[0].skillId).toBe("form-draft");
    expect(seen[0].prompt).toBeUndefined();
  });

  test("확인이 none인 초안 스킬(발표·시트·홈페이지)은 카드 없이 초안만 낸다", async () => {
    registerDispatchExecutor("deck-draft", async () => ({ text: "만들었습니다.", draft: { kind: "deck", title: "물의 순환" } }));
    const result = await dispatchTurn({
      skillId: "deck-draft",
      request: "물의 순환 발표 만들어 줘",
      skillGate: { actor: admin, flags: {}, chip: null },
      ctx: { user: { _id: "admin-1", auth: "admin" }, academyId: "eval" },
    });
    expect(result.executed).toBe(true);
    expect(result.confirmation).toBeNull();
    expect(result.draft).toEqual({ kind: "deck", title: "물의 순환" });
  });

  test("이전에 낸 제안 카드는 진행을 누르면 한 번만 실행된다", async () => {
    let ran = 0;
    registerDispatchExecutor("form-draft", async () => {
      ran += 1;
      return { text: "시간표 초안입니다.", draft: { kind: "form", title: "시간표" } };
    });
    const proposed = {
      confirmation: await issueCard({
        academyId: "eval",
        ctx: { user: { _id: "admin-1", auth: "admin" } },
        skillId: "form-draft",
        stage: "propose",
        request: "시간표 양식을 만들어줘",
        summary: "양식 스킬로 초안을 만들 수 있습니다. 진행할까요?",
        title: "양식",
        payload: { request: "시간표 양식을 만들어줘", role: "admin" },
      }),
    };
    const proceeded = await redeemDispatch({
      academyId: "eval",
      actorId: "admin-1",
      user: { _id: "admin-1", auth: "admin" },
      confirmationId: proposed.confirmation.id,
      action: "proceed",
    });
    expect(proceeded.ok).toBe(true);
    expect(ran).toBe(1);
    expect(proceeded.draft.confirmationId).toBe(proceeded.confirmation.id);
    expect(proceeded.confirmation.stage).toBe("before_apply");
    const again = await redeemDispatch({
      academyId: "eval",
      actorId: "admin-1",
      user: { _id: "admin-1", auth: "admin" },
      confirmationId: proposed.confirmation.id,
      action: "proceed",
    });
    expect(again.ok).toBe(false);
    expect(again.code).toBe("CONSUMED");
    expect(ran).toBe(1);
    const applied = await redeemDispatch({
      academyId: "eval",
      actorId: "admin-1",
      user: { _id: "admin-1", auth: "admin" },
      confirmationId: proceeded.confirmation.id,
      action: "apply",
    });
    expect(applied.applied).toBe(true);
    const appliedAgain = await redeemDispatch({
      academyId: "eval",
      actorId: "admin-1",
      user: { _id: "admin-1", auth: "admin" },
      confirmationId: proceeded.confirmation.id,
      action: "apply",
    });
    expect(appliedAgain.code).toBe("CONSUMED");
  });

  test("two proceeds that arrive together run the executor once", async () => {
    let ran = 0;
    registerDispatchExecutor("form-draft", async () => {
      ran += 1;
      return { text: "시간표 초안입니다.", draft: { kind: "form", title: "시간표" } };
    });
    const proposed = await oldProposal();
    const proceed = () =>
      redeemDispatch({
        academyId: "eval",
        actorId: "admin-1",
        user: { _id: "admin-1", auth: "admin" },
        confirmationId: proposed.confirmation.id,
        action: "proceed",
      });
    const results = await Promise.all([proceed(), proceed()]);
    expect(ran).toBe(1);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok).code).toBe("CONSUMED");
  });

  test("a store that refuses the spend stops the run", async () => {
    let ran = 0;
    registerDispatchExecutor("form-draft", async () => {
      ran += 1;
      return { text: "시간표 초안입니다.", draft: { kind: "form", title: "시간표" } };
    });
    const rows = new Map();
    registerConfirmationPort({
      save: async (_academyId, record) => rows.set(record.id, record),
      get: async (_academyId, id) => rows.get(id) || null,
      spend: async () => false,
    });
    const proposed = await oldProposal();
    const result = await redeemDispatch({
      academyId: "eval",
      actorId: "admin-1",
      user: { _id: "admin-1", auth: "admin" },
      confirmationId: proposed.confirmation.id,
      action: "proceed",
    });
    expect(result).toMatchObject({ ok: false, code: "CONSUMED" });
    expect(ran).toBe(0);
  });

  test("a chosen form chip previews without a proposal", async () => {
    let ran = 0;
    registerDispatchExecutor("form-draft", async () => {
      ran += 1;
      return { text: "바로 미리보기", draft: { kind: "form", title: "시간표" } };
    });
    const result = await dispatchTurn({
      skillId: "form-draft",
      request: "시간표 양식을 만들어줘",
      skillGate: {
        actor: admin,
        flags: {},
        chip: { id: "form-draft", title: "양식", allowedTools: [] },
      },
      ctx: { user: { _id: "admin-1", auth: "admin" }, academyId: "eval" },
    });
    expect(ran).toBe(1);
    expect(result.draft.title).toBe("시간표");
    expect(result.confirmation.stage).toBe("before_apply");
  });

  test("a teacher and a student do not get a form proposal", async () => {
    const deniedTeacher = planDispatch({ actor: teacher, flags: {}, chip: null, capability: form });
    expect(deniedTeacher.decision).toBe("deny");
    expect(deniedTeacher.reasonCode).toBe("ROLE_DENIED");
    const deniedStudent = await dispatchTurn({
      skillId: "form-draft",
      request: "시간표 양식을 만들어줘",
      skillGate: { actor: student, flags: {}, chip: null },
      ctx: { user: { _id: "student-1" }, academyId: "eval" },
    });
    expect(deniedStudent.executed).toBe(false);
    expect(deniedStudent.confirmation).toBeNull();
    expect(deniedStudent.text).toContain("학생");
  });

  test("owner runs a low-cost draft at once, and a write skill never runs first", () => {
    const allowed = planDispatch({ actor: owner, flags: {}, chip: null, capability: form });
    expect(allowed.stage).toBe("execute");
    expect(allowed.executeNow).toBe(true);
    const write = planDispatch({
      actor: owner,
      flags: {},
      chip: { id: "save-form", title: "저장", allowedTools: [] },
      capability: writeSkill,
    });
    expect(write.executeNow).toBe(false);
    expect(write.stage).toBe("before_execute");
  });

  test("an image result shows in chat without an apply card", async () => {
    const seen = [];
    registerAuditPort((entry) => seen.push(entry));
    const picture = { url: "https://example.com/a.png", alt: "막대 차트", key: "eval/alter/a.png" };
    // 예전 실행기처럼 image 초안을 돌려줘도 반영할 곳이 없으니 카드가 붙지 않는다.
    registerDispatchExecutor("generate_image", async () => ({
      text: "이미지를 만들었습니다.",
      draft: { kind: "image", images: [picture] },
      images: [picture],
    }));
    const proposed = await dispatchTurn({
      skillId: "generate_image",
      request: "막대 차트 그림을 만들어 줘",
      skillGate: { actor: teacher, flags: { imageGenEnabled: true }, chip: null },
      ctx: { user: { _id: "teacher-1", auth: "member" }, academyId: "eval" },
    });
    expect(proposed.confirmation.stage).toBe("propose_execute");
    const proceeded = await redeemDispatch({
      academyId: "eval",
      actorId: "teacher-1",
      user: { _id: "teacher-1", auth: "member" },
      confirmationId: proposed.confirmation.id,
      action: "proceed",
    });
    expect(proceeded.ok).toBe(true);
    expect(proceeded.images).toEqual([picture]);
    expect(proceeded.draft).toBeNull();
    expect(proceeded.confirmation).toBeNull();
    const ran = seen.find((entry) => entry.decision === "execute");
    expect(ran.confirmationId).toBe("");
  });

  test("a review result keeps its report and gets no apply card", async () => {
    const review = { summary: "맞춤법 두 곳", items: [{ level: "minor", comment: "띄어쓰기" }] };
    registerDispatchExecutor("document-review", async () => ({
      text: "문서 점검 결과입니다.",
      review,
      draft: null,
    }));
    const proceeded = await dispatchTurn({
      skillId: "document-review",
      request: "이 문서 점검해 줘",
      skillGate: { actor: teacher, flags: {}, chip: null },
      ctx: { user: { _id: "teacher-1", auth: "member" }, academyId: "eval" },
    });
    expect(proceeded.executed).toBe(true);
    expect(proceeded.review).toEqual(review);
    expect(proceeded.confirmation).toBeNull();
    expect(proceeded.text).toBe("문서 점검 결과입니다.");
  });

  test("apply without a card does not count as saved", () => {
    const missing = redeemConfirmation(null, { actorId: "admin-1", action: "apply" });
    expect(missing.ok).toBe(false);
    const card = issueConfirmation({ skillId: "form-draft", stage: "propose", actorId: "admin-1", request: "시간표" });
    const wrong = redeemConfirmation(card, { actorId: "admin-1", action: "apply" });
    expect(wrong.code).toBe("STAGE");
  });

});

describe("질문·불만은 규칙으로 스킬을 고르지 않는다 (2026-12-10 사용 테스트)", () => {
  test("되묻기와 불만은 모델에 넘긴다", () => {
    expect(matchDispatchIntent("왜 시를 써달라는데 이미지를 생성하죠?")).toBeNull();
    expect(matchDispatchIntent("어디에 문서를 넣었나요?")).toBeNull();
    expect(matchDispatchIntent("이미지 말고 글로 작성해줘")).toBeNull();
  });

  test("「지어내지 말고」는 불만이 아니라 조건이다", () => {
    expect(matchDispatchIntent("2학년 과학 세특 빈 학생 초안 써 줘. 없는 일은 지어내지 말고")).toBe("evaluation-draft");
    expect(matchDispatchIntent("세특 초안 써 줘. 추측하지는 말고 있는 자료만으로")).toBe("evaluation-draft");
    expect(matchDispatchIntent("그림 만들지 말고 글로 작성해줘")).toBeNull();
  });

  test("글을 써 달라는 요청은 이미지로 가지 않는다", () => {
    expect(matchDispatchIntent("가을 이미지가 떠오르는 시를 써줘")).toBeNull();
    expect(matchDispatchIntent("봄 소풍 일러스트 그려 줘")).toBe("generate_image");
  });

  test("활동을 만들어 달라는 요청은 활동 초안으로 간다", () => {
    expect(matchDispatchIntent("나의 보드 활동에 게임 활동을 만들어주세요")).toBe("activity-draft");
    expect(matchDispatchIntent("활동 미제출 학생 알려줘")).toBeNull();
  });
});

/**
 * 2026-12-11 하루 평가 10번: "2학년 과학 세부 능력 및 특기 사항 비어 있는 학생 초안 만들어 줘"를 규칙이 바로 평가 초안으로
 * 넘겼는데, 수업 문맥은 use_skill 안에서만 채워 실행기가 수업 id 없이 불렸다. 화면에는 "입력값을 확인해 주세요."만 떴다.
 * 문맥 찾기를 dispatch 한 곳으로 옮기고, 필수 문맥이 없으면 실행기를 부르지 않는다.
 */
describe("dispatch 문맥 단계", () => {
  beforeEach(() => resetDispatchState());
  const gate = { actor: teacher, flags: {}, chip: null };
  const ctx = { user: { _id: "teacher-1", auth: "member" }, academyId: "eval", userMessage: "2학년 과학 세특 초안 만들어 줘" };

  test("규칙으로 넘긴 평가 초안도 문맥 단계가 수업을 채운 뒤 실행한다", async () => {
    let seen = null;
    registerDispatchExecutor("evaluation-draft", async ({ context }) => {
      seen = context;
      return { text: "3명 초안을 만들었습니다.", draft: { kind: "evaluation", csv: "x" } };
    });
    registerDispatchContext("evaluation-draft", async ({ ctx: given, request }) => ({
      ctx: { ...given, pageContext: { syllabusId: "s1", classTitle: "2학년 과학", request } },
      note: " 「2학년 과학」 평가 표에는 아직 넣지 않았습니다.",
    }));
    const result = await dispatchTurn({ skillId: "evaluation-draft", request: ctx.userMessage, skillGate: gate, ctx });
    expect(seen.syllabusId).toBe("s1");
    expect(result.executed).toBe(true);
    expect(result.text).toBe("3명 초안을 만들었습니다. 「2학년 과학」 평가 표에는 아직 넣지 않았습니다.");
  });

  /**
   * 2026-12-12: 세특 초안 뒤 카드는 "반영"이었고 누르면 아무것도 저장하지 않았다. 저장 단계가 있으면 그 쓰기 카드를 쓴다.
   */
  test("저장 단계가 있으면 반영 카드 대신 저장 카드를 쓰고, 안내는 수업 줄 뒤에 붙인다", async () => {
    registerDispatchExecutor("evaluation-draft", async () => ({ text: "3명 초안을 만들었습니다.", draft: { kind: "evaluation", csv: "x" } }));
    registerDispatchContext("evaluation-draft", async ({ ctx: given }) => ({
      ctx: { ...given, pageContext: { syllabusId: "s1" } },
      note: " 수업은 「2학년 과학」으로 골랐습니다.",
    }));
    let seen = null;
    registerDispatchSaver("evaluation-draft", async ({ ctx: given, draft }) => {
      seen = { academyId: given.academyId, draft };
      return { confirmation: { id: "save-card", stage: "before_execute" }, line: " 확인 카드를 누르면 저장됩니다." };
    });
    const result = await dispatchTurn({ skillId: "evaluation-draft", request: ctx.userMessage, skillGate: gate, ctx });
    expect(seen).toEqual({ academyId: "eval", draft: { kind: "evaluation", csv: "x" } });
    expect(result.confirmation.id).toBe("save-card");
    expect(result.draft.confirmationId).toBe("save-card");
    expect(result.text).toBe("3명 초안을 만들었습니다. 수업은 「2학년 과학」으로 골랐습니다. 확인 카드를 누르면 저장됩니다.");
  });

  test("저장 단계가 카드를 못 만들거나 실패하면 예전 반영 카드로 남는다", async () => {
    registerDispatchExecutor("evaluation-draft", async () => ({ text: "초안", draft: { kind: "evaluation", csv: "x" } }));
    registerDispatchContext("evaluation-draft", async ({ ctx: given }) => ({ ctx: { ...given, pageContext: { syllabusId: "s1" } } }));
    registerDispatchSaver("evaluation-draft", async () => {
      throw new Error("boom");
    });
    const failed = await dispatchTurn({ skillId: "evaluation-draft", request: ctx.userMessage, skillGate: gate, ctx });
    expect(failed.confirmation.stage).toBe("before_apply");
    registerDispatchSaver("evaluation-draft", async () => ({ line: " 평가 표에는 아직 넣지 않았습니다(권한 없음)." }));
    const refused = await dispatchTurn({ skillId: "evaluation-draft", request: ctx.userMessage, skillGate: gate, ctx });
    expect(refused.confirmation.stage).toBe("before_apply");
    expect(refused.text).toBe("초안 평가 표에는 아직 넣지 않았습니다(권한 없음).");
    registerDispatchExecutor("evaluation-draft", async () => ({ text: "초안\n\n- 가온: 본 것 ___", draft: { kind: "evaluation", csv: "x" } }));
    const listed = await dispatchTurn({ skillId: "evaluation-draft", request: ctx.userMessage, skillGate: gate, ctx });
    expect(listed.text).toBe("초안\n\n- 가온: 본 것 ___\n\n평가 표에는 아직 넣지 않았습니다(권한 없음)."); // 목록의 마지막 줄에 붙지 않는다
  });

  test("문맥 단계가 멈추면 실행기를 부르지 않고 그 말을 돌려준다", async () => {
    let ran = 0;
    registerDispatchExecutor("evaluation-draft", async () => {
      ran += 1;
      return { text: "x" };
    });
    registerDispatchContext("evaluation-draft", async () => ({ stop: "이름이 맞는 수업이 여럿입니다." }));
    const result = await dispatchTurn({ skillId: "evaluation-draft", request: "과학 세특 초안", skillGate: gate, ctx });
    expect(ran).toBe(0);
    expect(result.reasonCode).toBe("NEED_CONTEXT");
    expect(result.text).toContain("여럿");
    expect(result.ask).toBeUndefined();
    const ask = { id: "a1", question: "어느 수업인가요?" };
    registerDispatchContext("evaluation-draft", async () => ({ stop: "이름이 맞는 수업이 여럿입니다.", ask }));
    const asked = await dispatchTurn({ skillId: "evaluation-draft", request: "과학 세특 초안", skillGate: gate, ctx });
    expect(ran).toBe(0);
    expect(asked.ask).toEqual(ask);
  });

  test("필수 문맥이 없으면 실행기 대신 할 수 있는 화면을 알려 준다", async () => {
    let ran = 0;
    registerDispatchExecutor("archive-draft", async () => {
      ran += 1;
      return { text: "x" };
    });
    const result = await dispatchTurn({ skillId: "archive-draft", request: "기록 초안 써 줘", skillGate: gate, ctx });
    expect(ran).toBe(0);
    expect(result.reasonCode).toBe("NEED_CONTEXT");
    expect(result.text).toContain("학생 기록 화면");
    expect(missingContext(getCapability("archive-draft"), { label: "진로" })).toBe("");
    expect(missingContext(getCapability("form-draft"), {})).toBe("");
  });

  test("실행기의 요청 오류(4xx)는 턴을 끝내지 않고 한국어 이유로 돌려준다", async () => {
    registerDispatchExecutor("evaluation-draft", async () => {
      const err = new Error("초안을 작성할 평가 항목이 없습니다.");
      err.status = 400;
      throw err;
    });
    const page = { ...ctx, pageContext: { pageType: "evaluation", syllabusId: "s1", csv: "x" } };
    const result = await dispatchTurn({ skillId: "evaluation-draft", request: "세특 초안", skillGate: gate, ctx: page });
    expect(result.executed).toBe(false);
    expect(result.reasonCode).toBe("SKILL_REFUSED");
    expect(result.text).toContain("평가 항목이 없습니다");
  });

  test("모델·서버 오류(5xx)는 그대로 올린다", async () => {
    registerDispatchExecutor("evaluation-draft", async () => {
      const err = new Error("AI_TIMEOUT");
      err.status = 504;
      throw err;
    });
    const page = { ...ctx, pageContext: { pageType: "evaluation", syllabusId: "s1", csv: "x" } };
    await expect(
      dispatchTurn({ skillId: "evaluation-draft", request: "세특 초안", skillGate: gate, ctx: page })
    ).rejects.toThrow("AI_TIMEOUT");
  });
});

describe("일정 넣기와 초안이 함께 든 요청은 모델에 넘긴다 (#730)", () => {
  test("상담 일정 3건 + 공지 초안은 문서 초안 스킬로 바로 가지 않는다", () => {
    const text = [
      "12월 17일(목) 14:00~14:30 사랑01 학부모 상담",
      "14:30~15:00 사랑02 학부모 상담",
      "15:00~15:30 사랑03 학부모 상담",
      "장소는 모두 2-1 교실",
      "그리고 학부모 상담 안내 공지 초안도 보드에 써줘",
    ].join("\n");
    expect(matchDispatchIntent(text)).toBeNull();
    expect(matchDispatchIntent("내일 3시에 회의 잡아 주고 회의록 초안도 써 줘")).toBeNull();
  });

  test("기한만 말한 초안 요청은 그대로 초안 스킬이다", () => {
    expect(matchDispatchIntent("학부모 상담 안내 공지 초안 써 줘")).toBe("document-draft");
    expect(matchDispatchIntent("12월 17일 학부모 상담 주간 공지 초안 써 줘")).toBe("document-draft");
  });
});

describe("확인을 누른 뒤의 저장 단계 문맥", () => {
  beforeEach(() => resetDispatchState());

  const proceed = async (extra) => {
    const seen = [];
    registerDispatchExecutor("form-draft", async () => ({ text: "초안입니다.", draft: { kind: "form", title: "시간표" } }));
    registerDispatchSaver("form-draft", async ({ ctx }) => {
      seen.push(ctx);
      return null;
    });
    const card = await issueCard({
      academyId: "eval",
      ctx: { user: { _id: "admin-1", auth: "admin" } },
      skillId: "form-draft",
      stage: "propose",
      request: "시간표 양식을 만들어줘",
      summary: "진행할까요?",
      title: "양식",
      payload: { request: "시간표 양식을 만들어줘", role: "admin" },
    });
    const out = await redeemDispatch({ academyId: "eval", actorId: "admin-1", user: { _id: "admin-1", auth: "admin" }, confirmationId: card.id, action: "proceed", ...extra });
    expect(out.ok).toBe(true);
    return seen[0];
  };

  test("학교 시간대를 받으면 저장 단계 문맥에 싣는다", async () => {
    expect((await proceed({ timeZone: "America/New_York" })).timeZone).toBe("America/New_York");
  });

  test("받지 않으면 문맥이 전과 같다(시간대 칸이 없다 = 서울)", async () => {
    expect("timeZone" in (await proceed({}))).toBe(false);
  });
});
