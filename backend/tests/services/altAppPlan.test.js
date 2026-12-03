import fs from "fs";
import path from "path";
import { CANNED_APPS } from "../../src/services/altAppCanned.js";
import { checkAppHtml } from "../../src/services/altAppCheck.js";
import { generateAppDraft } from "../../src/services/altAppStudio.js";
import {
  PLAN_MAX_TOKENS,
  beginStudioTurn,
  buildPlanRequest,
  confirmPlanState,
  derivePlanFromApp,
  mockPlanTurn,
  proposalsForMessage,
  renderPlanSpec,
  runPlanTurn,
} from "../../src/services/altAppPlan.js";

const backendRoot = path.resolve(__dirname, "../..");
const SECRET = "sk-plan-should-not-print";

describe("앱 계획", () => {
  test("모호하면 짧게 묻고, 구체적이면 2~3개 안을 낸다", () => {
    const asked = mockPlanTurn({ message: "앱", history: [] });
    expect(asked.proposals).toEqual([]);
    expect(asked.questions.length).toBeGreaterThan(0);
    expect(asked.questions.length).toBeLessThanOrEqual(2);
    expect(asked.reply).not.toMatch(/<html/i);

    const proposed = mockPlanTurn({
      message: "학생 독서 기록장",
      history: [{ role: "assistant", text: asked.reply }],
    });
    expect(proposed.proposals.length).toBeGreaterThanOrEqual(2);
    expect(proposed.proposals.length).toBeLessThanOrEqual(3);
    expect(proposed.proposals[0].collections[0].name).toBe("entries");
    expect(proposed.proposals[0].collections[0].fields.map((field) => field.key)).toEqual(
      CANNED_APPS.reading.dataNeeds[0].fields.map((field) => field.key)
    );
  });

  test("계획 요청은 짧고 HTML을 넣지 않는다", async () => {
    const request = buildPlanRequest({
      message: "독서 기록장",
      history: [{ role: "user", text: "<html><script>var api_key = '" + SECRET + "'</script></html>" }],
    });
    expect(request.maxTokens).toBe(PLAN_MAX_TOKENS);
    expect(request.maxTokens).toBeLessThanOrEqual(800);
    expect(request.system).toMatch(/do not write html/i);
    expect(request.prompt).not.toMatch(/<!DOCTYPE|<html/i);
    expect(request.prompt).not.toContain(SECRET);

    const previous = process.env.ALT_APP_STUDIO_MOCK;
    process.env.ALT_APP_STUDIO_MOCK = "1";
    try {
      const result = await runPlanTurn({
        message: "학생 독서 기록장",
        history: [],
        academy: { aiApiKey: SECRET },
      });
      expect(result.mocked).toBe(true);
      expect(result.tokenUsage).toBeNull();
      expect(result.proposals.length).toBeGreaterThanOrEqual(2);
      expect(result.html).toBeUndefined();
      expect(JSON.stringify(result)).not.toContain(SECRET);
    } finally {
      if (previous == null) delete process.env.ALT_APP_STUDIO_MOCK;
      else process.env.ALT_APP_STUDIO_MOCK = previous;
    }
  });

  test("계획이 확정되기 전에는 화면 생성을 시작하지 않는다", () => {
    expect(() => beginStudioTurn({
      mode: "draft",
      html: "<h1>앱을 만들고 있어요</h1>",
      plan: { status: "planning", confirmed: null },
      message: "독서 기록장",
    })).toThrow(/계획을 정한 뒤/);

    const structural = beginStudioTurn({
      mode: "edit",
      html: "<html><body><main>기록</main></body></html>",
      plan: { status: "confirmed", confirmed: proposalsForMessage("독서")[0] },
      message: "기록 칸에 메모 필드를 추가해 줘",
    });
    expect(structural.needsPlanConfirm).toBe(true);
    expect(structural.proposals).toHaveLength(2);

    const visual = beginStudioTurn({
      mode: "edit",
      html: "<html><body><main>기록</main></body></html>",
      plan: { status: "confirmed", confirmed: proposalsForMessage("독서")[0] },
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
    const plan = proposalsForMessage("독서 기록장")[0];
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
    expect(routes).toContain('router.post("/:formId/plan/derive", isLoggedIn, altApps.derivePlan)');
    const confirmAt = routes.indexOf('router.post("/:formId/plan/confirm"');
    const planAt = routes.indexOf('router.post("/:formId/plan", isLoggedIn, altApps.planTurn)');
    expect(confirmAt).toBeGreaterThan(-1);
    expect(confirmAt).toBeLessThan(planAt);
    const studio = controller.slice(controller.indexOf("export const studio"));
    const guardAt = studio.indexOf("beginStudioTurn");
    const generateAt = studio.indexOf("runAppStudioTurn");
    expect(guardAt).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(generateAt);
    expect(controller).toContain("runPlanTurn");
    expect(controller).toContain("confirmAppPlan");
  });
});
