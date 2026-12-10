import { issueConfirmation, redeemConfirmation } from "../../core/confirmation.js";
import { planDispatch } from "../../policy/dispatchPlan.js";
import { actorFromAlterCtx } from "../../policy/skillGate.js";
import {
  dispatchTurn,
  redeemDispatch,
  registerConfirmationPort,
  registerDispatchExecutor,
  resetDispatchState,
} from "../dispatch.js";
import { registerAuditPort } from "../auditPort.js";
import { dispatchSkillForMessage, matchDispatchIntent } from "../intent.js";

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

describe("dispatch confirmation", () => {
  beforeEach(() => resetDispatchState());

  test("a timetable request matches form-draft and ignores submission wording", () => {
    expect(matchDispatchIntent("시간표 양식을 만들어줘")).toBe("form-draft");
    expect(matchDispatchIntent("막대 차트 그림을 만들어 줘")).toBe("generate_image");
    // 학교 데이터 차트는 모델이 숫자를 먼저 찾도록 바로 그림으로 넘기지 않는다.
    expect(matchDispatchIntent("학년별 학생 수를 보여 주는 막대 차트 그림을 만들어 줘")).toBeNull();
    expect(matchDispatchIntent("과목별 평균 점수 그래프 그려 줘")).toBeNull();
    expect(matchDispatchIntent("봄 소풍 일러스트 그려 줘")).toBe("generate_image");
    expect(matchDispatchIntent("학부모 상담 공지 초안 써줘")).toBe("document-draft");
    expect(matchDispatchIntent("미제출 양식이 있으면 알려줘")).toBeNull();
    expect(dispatchSkillForMessage("시간표 양식을 만들어줘", { id: "syllabus-draft" })).toBeNull();
  });

  test("no chip proposes and does not run the executor", async () => {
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
    expect(ran).toBe(0);
    expect(result.draft).toBeNull();
    expect(result.confirmation.stage).toBe("propose");
    expect(result.text).toContain("진행할까요?");
    // 확인을 누르면 실행할 요청문을 카드에서 볼 수 있다.
    expect(result.text).toContain("실행할 요청: 「시간표 양식을 만들어줘」");
    expect(seen.map((entry) => entry.decision)).toEqual(["propose"]);
    expect(seen[0].skillId).toBe("form-draft");
    expect(seen[0].prompt).toBeUndefined();
  });

  test("the proposal card runs the executor once", async () => {
    let ran = 0;
    registerDispatchExecutor("form-draft", async () => {
      ran += 1;
      return { text: "시간표 초안입니다.", draft: { kind: "form", title: "시간표" } };
    });
    const proposed = await dispatchTurn({
      skillId: "form-draft",
      request: "시간표 양식을 만들어줘",
      skillGate: { actor: admin, flags: {}, chip: null },
      ctx: { user: { _id: "admin-1", auth: "admin" }, academyId: "eval" },
    });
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
    const proposed = await dispatchTurn({
      skillId: "form-draft",
      request: "시간표 양식을 만들어줘",
      skillGate: { actor: admin, flags: {}, chip: null },
      ctx: { user: { _id: "admin-1", auth: "admin" }, academyId: "eval" },
    });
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
    const proposed = await dispatchTurn({
      skillId: "form-draft",
      request: "시간표 양식을 만들어줘",
      skillGate: { actor: admin, flags: {}, chip: null },
      ctx: { user: { _id: "admin-1", auth: "admin" }, academyId: "eval" },
    });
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

  test("owner may be proposed, and a write skill never runs first", () => {
    const allowed = planDispatch({ actor: owner, flags: {}, chip: null, capability: form });
    expect(allowed.stage).toBe("propose");
    expect(allowed.executeNow).toBe(false);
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
    const proposed = await dispatchTurn({
      skillId: "document-review",
      request: "이 문서 점검해 줘",
      skillGate: { actor: teacher, flags: {}, chip: null },
      ctx: { user: { _id: "teacher-1", auth: "member" }, academyId: "eval" },
    });
    const proceeded = await redeemDispatch({
      academyId: "eval",
      actorId: "teacher-1",
      user: { _id: "teacher-1", auth: "member" },
      confirmationId: proposed.confirmation.id,
      action: "proceed",
    });
    expect(proceeded.ok).toBe(true);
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

  test("글을 써 달라는 요청은 이미지로 가지 않는다", () => {
    expect(matchDispatchIntent("가을 이미지가 떠오르는 시를 써줘")).toBeNull();
    expect(matchDispatchIntent("봄 소풍 일러스트 그려 줘")).toBe("generate_image");
  });

  test("활동을 만들어 달라는 요청은 활동 초안으로 간다", () => {
    expect(matchDispatchIntent("나의 보드 활동에 게임 활동을 만들어주세요")).toBe("activity-draft");
    expect(matchDispatchIntent("활동 미제출 학생 알려줘")).toBeNull();
  });
});
