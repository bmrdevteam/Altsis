/**
 * /api/ai/alter/eval/routing — 측정 화면의 「라우터 채점」(#872).
 *  POST { split: "dev"|"heldout" } 학원 AI 설정의 키로 채점을 시작한다. GET 지금 상태와 숫자.
 * 학원 관리자만 쓴다. 학원 키로 모델을 부르므로 사용량이 든다. 키와 문장별 결과는 내보내지 않는다.
 */
import { Academy } from "../models/index.js";
import { createRoutingRuns } from "../alter/eval/routing/serverRun.js";
import { loadSplit } from "../alter/eval/routing/load.js";
import { shadowSettings } from "../alter/routing/shadowBudget.js";
import { isScriptedDemoKey } from "../alter/providers/scripted.js";
import { logAIUsage } from "../services/aiUsage.js";
import { logger } from "../log/logger.js";

const loadSettings = async (academyId) => {
  const row = await Academy.findOne({ academyId }).select("+aiApiKey aiProvider aiModel alterRouterShadow").lean();
  if (!row) return null;
  const apiKey = String(row.aiApiKey || "");
  if (apiKey && isScriptedDemoKey(apiKey)) return { provider: "", apiKey: "", model: "" };
  // 실서버 그림자 호출과 같은 모델을 잰다: 그림자 모델이 있으면 그것, 없으면 학원 모델.
  return {
    provider: row.aiProvider || "gemini",
    apiKey,
    model: shadowSettings(row).model || String(row.aiModel || ""),
  };
};

const makeComplete = (settings) => async (req) => {
  const { llm } = await import("../services/alterLlm.js");
  return llm.plain({ provider: settings.provider, apiKey: settings.apiKey, model: settings.model, ...req, temperature: 0, maxTokens: 400 });
};

export const routingRuns = createRoutingRuns({ loadSettings, makeComplete, loadCases: loadSplit, logUsage: logAIUsage });

const isAdmin = (user) => user?.auth === "admin";

export const getRoutingRun = (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).send({ message: "PERMISSION_DENIED" });
  return res.status(200).send({ run: routingRuns.status(req.user.academyId) });
};

export const startRoutingRun = async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).send({ message: "PERMISSION_DENIED" });
  try {
    const { view, finished } = await routingRuns.start({
      academyId: req.user.academyId,
      user: req.user,
      split: String(req.body?.split || "heldout"),
    });
    finished.catch((err) => logger.error(`routing eval run failed: ${err?.code || "RUN_FAILED"}`));
    return res.status(202).send({ run: view });
  } catch (err) {
    if (err?.status) return res.status(err.status).send({ message: err.code, retryAfterMs: err.retryAfterMs });
    logger.error(`routing eval start failed: ${err?.code || "START_FAILED"}`);
    return res.status(500).send({ message: "START_FAILED" });
  }
};
