/**
 * 서버에서 돌리는 라우터 채점(#872). 관리자가 측정 화면에서 누르면 학원 AI 설정에 저장된
 * 키·회사·모델(그림자 모델이 있으면 그것)로 골든 세트를 모델 라우터로 분류하고 규칙 라우터와 비교한다.
 * GitHub 비밀값 없이 AI 설정에서 바꾼 키가 그대로 쓰인다.
 *
 *  - 키는 서버 안에서만 쓴다. 상태·응답·로그에 키를 넣지 않는다.
 *  - 숫자만 돌려준다. 문장별 결과(results)와 실패 문구는 어느 분할이든 내지 않는다(README 누출 방지 절차).
 *  - 학원마다 한 번에 하나만 돌고, 다 끝나면 COOLDOWN_MS 동안 다시 시작하지 못한다(실패하면 바로 다시 된다).
 *  - 쓴 토큰은 학원 사용량(feature ROUTING_RUN_FEATURE)에 남긴다. 학원 키로 부르기 때문이다.
 *  - 상태는 서버 메모리에 둔다. 서버가 다시 뜨면 지워진다.
 */

import { addUsage } from "../../core/usage.js";
import { compareScores, modelPredict, predictAll } from "./modelRouterEval.js";
import { rulesRouter } from "./rulesRouter.js";
import { scoreCases } from "./score.js";

export const ROUTING_RUN_FEATURE = "alter-router-eval";
export const COOLDOWN_MS = 10 * 60 * 1000;
export const RUN_SPLITS = Object.freeze(["dev", "heldout"]);
const CONCURRENCY = 4;

export class RoutingRunError extends Error {
  constructor(code, status, extra = {}) {
    super(code);
    this.code = code;
    this.status = status;
    Object.assign(this, extra);
  }
}

/** 채점 결과에서 문장별 결과를 뺀 숫자만 남긴다. */
export const numbersOf = (score = {}) => {
  const { results: _results, ...numbers } = score;
  return numbers;
};

/** 규칙으로 돌아간 까닭(TIMEOUT·SCHEMA·오류 코드)별 건수. 문장은 남기지 않는다. */
export const fallbackCounts = (score = {}) =>
  (score.results || []).reduce((out, row) => {
    const reason = row.predicted?.fallback;
    if (reason) out[reason] = (out[reason] || 0) + 1;
    return out;
  }, {});

const publicView = (state) => {
  if (!state) return { state: "idle" };
  const { apiKey: _key, ...rest } = state;
  return { ...rest };
};

/**
 * @param {{
 *   loadSettings: (academyId: string) => Promise<{ provider: string, apiKey: string, model: string }|null>,
 *   makeComplete: (settings: object) => (req: object) => Promise<{ text: string, usage?: object }|null>,
 *   loadCases: (split: string) => object[],
 *   logUsage?: (academyId: string, entry: object) => Promise<void>|void,
 *   now?: () => number,
 *   concurrency?: number,
 * }} deps
 */
export const createRoutingRuns = (deps) => {
  const now = deps.now || Date.now;
  const runs = new Map();

  const execute = async (academyId, user, settings, state) => {
    let usage = null;
    let success = false;
    try {
      const cases = deps.loadCases(state.split);
      state.total = cases.length;
      const call = deps.makeComplete(settings);
      const complete = async (req) => {
        const out = await call(req);
        usage = addUsage(usage, out?.usage);
        return out;
      };
      const predicted = await predictAll(
        cases,
        async (one) => {
          const row = await modelPredict(one, { complete });
          state.done += 1;
          return row;
        },
        deps.concurrency || CONCURRENCY
      );
      const modelScore = scoreCases(cases, (one) => predicted.get(one.id));
      const rulesScore = scoreCases(cases, rulesRouter);
      const comparison = compareScores(rulesScore, modelScore, cases);
      Object.assign(state, {
        state: "done",
        finishedAt: now(),
        rules: numbersOf(rulesScore),
        modelRouter: numbersOf(modelScore),
        comparison,
        fallbackReasons: fallbackCounts(modelScore),
        allFallback: cases.length > 0 && comparison.fallbacks === cases.length,
        tokens: usage?.totalTokens || 0,
      });
      success = true;
    } catch (err) {
      // 오류 문구에는 공급자 응답이 섞일 수 있어 코드만 남긴다.
      Object.assign(state, { state: "failed", finishedAt: now(), error: String(err?.code || "RUN_FAILED").slice(0, 40), tokens: usage?.totalTokens || 0 });
    }
    if (deps.logUsage && usage?.totalTokens) {
      await deps.logUsage(academyId, {
        user,
        provider: settings.provider,
        model: settings.model,
        feature: ROUTING_RUN_FEATURE,
        success,
        tokenUsage: usage,
      });
    }
  };

  return {
    status: (academyId) => publicView(runs.get(academyId)),

    /** 채점을 시작하고 곧바로 시작 상태를 돌려준다. 끝까지 기다리려면 돌려준 finished를 기다린다(시험용). */
    start: async ({ academyId, user, split }) => {
      if (!RUN_SPLITS.includes(split)) throw new RoutingRunError("INVALID_SPLIT", 400);
      const prev = runs.get(academyId);
      if (prev?.state === "running") throw new RoutingRunError("ALREADY_RUNNING", 409);
      if (prev?.state === "done" && now() - prev.finishedAt < COOLDOWN_MS) {
        throw new RoutingRunError("COOLDOWN", 429, { retryAfterMs: COOLDOWN_MS - (now() - prev.finishedAt) });
      }
      const settings = await deps.loadSettings(academyId);
      if (!settings?.apiKey) throw new RoutingRunError("API_KEY_NOT_SET", 400);
      if (!settings.model) throw new RoutingRunError("MODEL_NOT_SET", 400);
      const state = {
        state: "running",
        split,
        provider: settings.provider,
        model: settings.model,
        startedAt: now(),
        startedBy: String(user?.userName || user?.userId || ""),
        done: 0,
        total: 0,
      };
      runs.set(academyId, state);
      const finished = execute(academyId, user, settings, state);
      return { view: publicView(state), finished };
    },
  };
};
