/**
 * 모델 라우터 그림자 호출(#871 2차). 채팅 턴과 따로 돌고, 결과는 응답에 쓰지 않는다.
 *
 *  - 학원 설정(alterRouterShadow)·샘플링·학교별 하루 호출 수·학원별 하루 토큰 상한은 routing/shadowBudget.js가 정한다.
 *  - 모델에는 routing/modelRouter.js가 만든 입력(가린 이번 말·최근 사용자 말 둘·화면 종류)만 간다.
 *  - 규칙 결과(routeTurn)와의 차이·지연·토큰은 감사 로그에 decision "shadow"로 남긴다. 사용자 말은 남기지 않는다.
 *  - 쓴 토큰은 학원 사용량(feature "alter-router-shadow")에도 남긴다. 학원 키로 부르기 때문이다.
 *
 * startShadowRoute는 약속을 돌려주지만 채팅 러너는 기다리지 않는다. 안에서 난 오류는 삼킨다.
 */

import { compareRoutes, modelRoute } from "../../routing/modelRouter.js";
import { routeTurn } from "../../routing/routeTurn.js";
import { recordShadowTokens, reserveShadow, shadowSettings } from "../../routing/shadowBudget.js";
import { recordSkillAudit } from "../../skills/auditPort.js";

export const SHADOW_FEATURE = "alter-router-shadow";
export const SHADOW_SKILL_ID = "model-router";

/** 감사 로그의 reasonCode. 실패면 실패 코드, 아니면 가장 무거운 차이 하나. */
export const shadowReason = (error, diff) => {
  if (error) return `ROUTER_${error}`;
  if (!diff?.compared) return "ROUTER_SCHEMA";
  if (!diff.sameSkill) return "SKILL_DIFF";
  if (diff.missingFamilies.length) return "FAMILY_MISSING";
  if (diff.extraFamilies.length) return "FAMILY_EXTRA";
  return "SAME";
};

/** 감사 로그 maskedQuery 자리에 넣을 요약. 사용자 말 대신 두 결과와 지연만 적는다. */
export const shadowSummary = ({ diff, ms, tokens }) =>
  [
    diff?.compared ? `rules=${diff.ruleSkill} model=${diff.modelSkill}` : "",
    diff?.missingFamilies?.length ? `missing=${diff.missingFamilies.join(",")}` : "",
    diff?.extraFamilies?.length ? `extra=${diff.extraFamilies.join(",")}` : "",
    `ms=${Math.max(0, Math.round(Number(ms) || 0))}`,
    `tokens=${Number(tokens) || 0}`,
  ]
    .filter(Boolean)
    .join(" ");

const shadowStore = () => import("../../../services/alterRouterShadow.js");
const defaultCounter = async () => (await shadowStore()).shadowCounter;
const defaultUsage = async (...args) => (await shadowStore()).logShadowUsage(...args);
const defaultComplete = (provider, model) => async (req) => {
  const { llm } = await import("../../../services/alterLlm.js");
  return llm.plain({ provider: provider.id, apiKey: provider.apiKey, model, ...req, temperature: 0, maxTokens: 400 });
};

/**
 * @param {{ prepared: object, chip?: object|null, customSkill?: object|null, deps?: object }} args
 *  prepared: prepareGatedTurn(...).prepared(ctx·input·mode·provider)
 *  deps: { counter, complete, audit, usage, random, now, clock } 시험에서 바꿔 끼운다.
 * @returns {Promise<{ run: boolean, reason: string }>}
 */
export const runShadowRoute = async ({ prepared, chip = null, customSkill = null, deps = {} }) => {
  const ctx = prepared?.ctx || {};
  const input = prepared?.input || {};
  const settings = shadowSettings(ctx.academy);
  if (!settings.enabled) return { run: false, reason: "OFF" };
  const provider = prepared?.provider || {};
  if (!provider.apiKey || ctx.scriptedDemo) return { run: false, reason: "NO_KEY" };
  const counter = deps.counter || (await defaultCounter());
  const turn = {
    mode: prepared?.mode || "chat",
    academyId: ctx.academyId,
    schoolId: String(ctx.school?._id || ctx.season?.school || ""),
    chip,
    customSkill: Boolean(customSkill),
    slash: false,
  };
  const reserved = await reserveShadow({ settings, turn, counter, now: deps.now, random: deps.random });
  if (!reserved.run) return reserved;

  const model = settings.model || provider.model;
  const routed = { message: input.message, history: input.history, pageContext: ctx.pageContext };
  const out = await modelRoute({
    input: routed,
    complete: deps.complete || defaultComplete(provider, model),
    clock: deps.clock,
  });
  const rules = routeTurn(routed);
  const diff = compareRoutes(rules, out.route);
  const tokens = Number(out.usage?.totalTokens) || 0;
  await recordShadowTokens({ counter, keys: reserved.keys, usage: out.usage });
  const audit = deps.audit || recordSkillAudit;
  await audit({
    academyId: ctx.academyId,
    userId: String(ctx.user?._id || ""),
    role: String(ctx.registration?.role || ""),
    skillId: SHADOW_SKILL_ID,
    kind: "route",
    decision: "shadow",
    reasonCode: shadowReason(out.error, diff),
    query: shadowSummary({ diff, ms: out.ms, tokens }),
    costEstimate: tokens,
  });
  if (out.usage && ctx.user?._id) {
    const usage = deps.usage || defaultUsage;
    await usage(ctx.academyId, {
      user: ctx.user,
      provider: provider.id,
      model,
      feature: SHADOW_FEATURE,
      success: !out.error,
      errorCode: out.error || undefined,
      tokenUsage: out.usage,
    });
  }
  return { run: true, reason: shadowReason(out.error, diff) };
};

/** 채팅 러너가 부른다. 기다리지 않아도 되게 오류를 삼킨 약속을 돌려준다. */
export const startShadowRoute = (args) => {
  try {
    return runShadowRoute(args).catch(() => ({ run: false, reason: "FAILED" }));
  } catch {
    return Promise.resolve({ run: false, reason: "FAILED" });
  }
};
