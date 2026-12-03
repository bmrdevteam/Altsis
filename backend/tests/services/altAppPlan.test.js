import fs from "fs";
import path from "path";
import { CANNED_APPS } from "../../src/services/altAppCanned.js";
import { checkAppHtml } from "../../src/services/altAppCheck.js";
import { generateAppDraft } from "../../src/services/altAppStudio.js";
import {
  PLAN_MAX_TOKENS,
  PLAN_QUESTION_CAP,
  beginStudioTurn,
  buildPlanRequest,
  confirmPlanState,
  derivePlanFromApp,
  emptyUnderstanding,
  mockPlanTurn,
  normalizeInterviewTurn,
  planFromUnderstanding,
  renderPlanSpec,
  runPlanTurn,
} from "../../src/services/altAppPlan.js";

const backendRoot = path.resolve(__dirname, "../..");
const SECRET = "sk-plan-should-not-print";

describe("앱 계획 인터뷰", () => {
  test("답에 따라 다음 질문 하나가 달라진다", () => {
    const reading = mockPlanTurn({ message: "학생 독서 기록", understanding: emptyUnderstanding(), askedCount: 0 });
    const quiz = mockPlanTurn({ message: "퀴즈", understanding: emptyUnderstanding(), askedCount: 0 });
    expect(reading.readyToBuild).toBe(false);
    expect(reading.question).toMatch(/무엇/);
    expect(reading.question).not.toMatch(/누가 주로/);
    expect(reading.options).toEqual(expect.arrayContaining(["제목", "느낀 점"]));
    expect(reading.multi).toBe(true);
    expect(reading.understanding.audience).toBe("학생");
    expect((reading.message.match(/\?/g) || []).length).toBe(1);

    expect(quiz.question).toMatch(/누가 주로/);
    expect(quiz.options).toEqual(["학생", "선생님", "학생과 선생님"]);
    expect(quiz.question).not.toBe(reading.question);

    const records = mockPlanTurn({
      message: "제목, 느낀 점",
      understanding: reading.understanding,
      askedCount: reading.askedCount,
    });
    expect(records.question).toMatch(/누가 보/);
    expect(records.understanding.records).toMatch(/제목/);
    expect(records.understanding.records).toMatch(/느낀 점/);
    expect(records.question).not.toBe(reading.question);

    const format = mockPlanTurn({
      message: "학생",
      understanding: quiz.understanding,
      askedCount: quiz.askedCount,
    });
    expect(format.question).toMatch(/형태/);
    expect(format.options).toEqual(expect.arrayContaining(["객관식", "단답"]));
    expect(format.understanding.audience).toBe("학생");
  });

  test("선택지 개수가 벗어나거나 HTML이면 거절하고, 만들 준비는 확인 둘이다", () => {
    expect(normalizeInterviewTurn({
      message: "누가 쓰나요?",
      question: "누가 쓰나요?",
      options: ["학생"],
      understanding: {},
      readyToBuild: false,
    })).toBeNull();
    expect(normalizeInterviewTurn({
      message: "고르세요",
      question: "고르세요",
      options: ["1", "2", "3", "4", "5", "6"],
      understanding: {},
      readyToBuild: false,
    })).toBeNull();
    expect(normalizeInterviewTurn({
      message: "<html>화면</html>",
      question: "무엇인가요?",
      understanding: {},
      readyToBuild: false,
    })).toBeNull();
    const ok = normalizeInterviewTurn({
      message: "학생과 선생님 중 누구인가요?",
      question: "누가 주로 쓰나요?",
      options: ["학생", "선생님", "학생과 선생님"],
      multi: false,
      understanding: { purpose: "수업 내용을 문제로 확인합니다." },
      readyToBuild: false,
    });
    expect(ok.options).toHaveLength(3);
    expect(ok.question).toBe("누가 주로 쓰나요?");
    expect(ok.readyToBuild).toBe(false);

    const early = mockPlanTurn({
      message: "이제 만들어",
      understanding: { purpose: "읽은 책을 남깁니다.", audience: "학생", focus: "records" },
      askedCount: 1,
    });
    expect(early.readyToBuild).toBe(true);
    expect(early.options).toEqual(["이대로 만들기", "더 이야기하기"]);
    expect(early.proposal.collections[0].name).toBe("entries");
    expect(early.proposal.collections[0].fields.map((field) => field.key)).toEqual(
      CANNED_APPS.reading.dataNeeds[0].fields.map((field) => field.key)
    );

    const capped = mockPlanTurn({
      message: "그냥 이어서",
      understanding: { purpose: "기록을 남깁니다.", focus: "" },
      askedCount: PLAN_QUESTION_CAP,
    });
    expect(capped.readyToBuild).toBe(true);
    expect(capped.understanding.audience).toBe("학생");
    expect(capped.understanding.screens).toBe("한 화면");
  });

  test("계획 요청은 이해만 넣고 HTML과 비밀 값을 넣지 않는다", async () => {
    const request = buildPlanRequest({
      message: "<html>" + SECRET + "</html>",
      understanding: { purpose: "독서", audience: SECRET },
      askedCount: 2,
    });
    expect(request.maxTokens).toBe(PLAN_MAX_TOKENS);
    expect(request.maxTokens).toBeLessThanOrEqual(800);
    expect(request.system).toMatch(/do not write html/i);
    expect(request.system).toMatch(/exactly one short question/i);
    expect(request.prompt).toContain("독서");
    expect(request.prompt).toContain("Questions already asked: 2");
    expect(request.prompt).not.toMatch(/<!DOCTYPE|<html/i);
    expect(request.prompt).not.toContain(SECRET);
    expect(request.prompt).not.toMatch(/Conversation so far/);

    const previous = process.env.ALT_APP_STUDIO_MOCK;
    process.env.ALT_APP_STUDIO_MOCK = "1";
    try {
      const result = await runPlanTurn({
        message: "퀴즈",
        understanding: emptyUnderstanding(),
        askedCount: 0,
        academy: { aiApiKey: SECRET },
      });
      expect(result.mocked).toBe(true);
      expect(result.tokenUsage).toBeNull();
      expect(result.html).toBeUndefined();
      expect(result.readyToBuild).toBe(false);
      expect(result.options.length).toBeGreaterThanOrEqual(2);
      expect(result.options.length).toBeLessThanOrEqual(5);
      expect(JSON.stringify(result)).not.toContain(SECRET);
    } finally {
      if (previous == null) delete process.env.ALT_APP_STUDIO_MOCK;
      else process.env.ALT_APP_STUDIO_MOCK = previous;
    }
  });

  test("계획이 확정되기 전에는 화면 생성을 시작하지 않는다", () => {
    const confirmed = planFromUnderstanding({
      purpose: "읽은 책을 남깁니다.",
      audience: "학생",
      records: "제목, 느낀 점",
      permissions: "자기만",
      screens: "한 화면",
    });
    expect(() => beginStudioTurn({
      mode: "draft",
      html: "<h1>앱을 만들고 있어요</h1>",
      plan: { status: "planning", confirmed: null },
      message: "독서 기록장",
    })).toThrow(/계획을 정한 뒤/);

    const structural = beginStudioTurn({
      mode: "edit",
      html: "<html><body><main>기록</main></body></html>",
      plan: { status: "confirmed", confirmed },
      message: "기록 칸에 메모 필드를 추가해 줘",
    });
    expect(structural.needsPlanConfirm).toBe(true);
    expect(structural.proposals).toHaveLength(2);

    const visual = beginStudioTurn({
      mode: "edit",
      html: "<html><body><main>기록</main></body></html>",
      plan: { status: "confirmed", confirmed },
      message: "글자를 더 크게 해 줘",
    });
    expect(visual.needsPlanConfirm).toBe(false);

    const legacy = beginStudioTurn({
      mode: "edit",
      html: "<html><body><main>기록</main></body></html>",
      plan: null,
      message: "기록 칸에 메모 필드를 추가해 줘",
    });
    expect(legacy.needsPlanConfirm).toBe(false);
  });

  test("확정한 계획의 기록 칸으로 만들고 버전을 남긴다", async () => {
    const plan = planFromUnderstanding({
      purpose: "읽은 책을 남깁니다.",
      audience: "학생",
      records: "제목, 느낀 점",
      permissions: "자기만",
      screens: "한 화면",
    });
    const saved = confirmPlanState({ revision: 1, versions: [] }, plan);
    expect(saved.status).toBe("confirmed");
    expect(saved.revision).toBe(2);
    expect(saved.versions).toHaveLength(1);
    expect(saved.versions[0].plan.collections[0].name).toBe("entries");

    const again = confirmPlanState(saved, { ...plan, title: "독서 기록장 수정" });
    expect(again.revision).toBe(3);
    expect(again.versions.map((item) => item.revision)).toEqual([2, 3]);

    const draft = await generateAppDraft({
      message: renderPlanSpec(saved.confirmed),
      mode: "draft",
      collections: saved.confirmed.collections,
    });
    expect(draft.keptPrevious).toBeFalsy();
    expect(draft.dataNeeds.map((item) => item.name)).toEqual(["entries"]);
    const reviewed = checkAppHtml(draft.html, { collections: saved.confirmed.collections });
    const undeclared = [...reviewed.errors, ...reviewed.warnings].filter((item) => (
      item.rule === "collection-undeclared" || item.rule === "field-undeclared"
    ));
    expect(undeclared).toEqual([]);

    const derived = derivePlanFromApp({
      title: "독서",
      description: "이미 있는 앱",
      collections: CANNED_APPS.reading.dataNeeds,
      capabilities: [],
      policyTemplate: "submission",
    });
    expect(derived.proposals).toHaveLength(1);
    expect(derived.proposals[0].collections[0].fields.map((field) => field.key)).toContain("title");
  });

  test("계획 엔드포인트가 생성보다 먼저 계획을 확인한다", () => {
    const routes = fs.readFileSync(path.join(backendRoot, "src/routes/altApps.js"), "utf8");
    const controller = fs.readFileSync(path.join(backendRoot, "src/controllers/altApps.js"), "utf8");
    expect(routes).toContain('router.post("/:formId/plan", isLoggedIn, altApps.planTurn)');
    expect(routes).toContain('router.post("/:formId/plan/confirm", isLoggedIn, altApps.confirmPlan)');
    expect(routes).toContain('router.post("/:formId/plan/understanding", isLoggedIn, altApps.saveUnderstanding)');
    const confirmAt = routes.indexOf('router.post("/:formId/plan/confirm"');
    const noteAt = routes.indexOf('router.post("/:formId/plan/understanding"');
    const planAt = routes.indexOf('router.post("/:formId/plan", isLoggedIn, altApps.planTurn)');
    expect(confirmAt).toBeGreaterThan(-1);
    expect(noteAt).toBeGreaterThan(confirmAt);
    expect(noteAt).toBeLessThan(planAt);
    const studio = controller.slice(controller.indexOf("export const studio"));
    const guardAt = studio.indexOf("beginStudioTurn");
    const generateAt = studio.indexOf("runAppStudioTurn");
    expect(guardAt).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(generateAt);
    expect(controller).toContain("runPlanTurn");
    expect(controller).toContain("readyToBuild");
    expect(controller).toContain("confirmAppPlan");
  });
});
