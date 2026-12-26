/**
 * /api/ai/alter/eval/runs — 시험 서버가 직접 돌리는 측정(alter/eval/live/serverLiveRun.js).
 *  POST { season, set, only?, failedOnly?, resume?, model?, effort?, tools?, tier?, upper? } 시작 → 202 { run } (작은 요약)
 *       model·effort·tools·tier: 이 회차에만 쓰는 모델·OpenAI 추론 강도·Gemini 도구 방식·고급 모델(tier=upper, upper: 후보 모델)(services/aiRunOverride.js, 학원·서버 설정은 그대로)
 *  GET  /:id            요약: 통과 수·Alt·캐시 비율·실패 문제 id와 까닭(답 원문 없음, Actions 로그에 그대로 찍힘)
 *  GET  /:id?detail=1   떨어진 문제의 답·도구·카드까지(로그인한 관리자만)
 *  GET  /:id?detail=all 모든 문제의 답(로그인한 관리자만, 따로 채점용)
 *  GET  /               최근 회차 요약 목록
 *  GET  /api/ai/alter/eval/models  학원 키·소유자 키로 쓸 수 있는 모델 이름(listEvalModels)
 *
 * 켜는 스위치는 서버 환경값 ALTER_EVAL_RUNS=on(시험 서버 배포에서만 넣음). 꺼져 있으면 없는 경로처럼 404.
 * 측정할 수 있는 학교는 ALTER_EVAL_SCHOOL(학교 이름에 든 말, 예: 시험용 햇살)로만 — 시험 서버가 운영 DB를 같이 쓰기 때문.
 * 턴은 POST /api/ai/alter와 같은 처리기(runAlter)를 저장 없이 서버 안에서 부른다. 확인 카드는 누르지 않는다.
 */
import { EVAL_CASE_SETS } from "../alter/eval/live/cases/index.js";
import { FAMILIES } from "../alter/eval/live/cases/baseline.js";
import { inProcessTurn } from "../alter/eval/live/inProcessTurn.js";
import { LiveRunError, createLiveRuns, summaryView } from "../alter/eval/live/serverLiveRun.js";
import { Season } from "../models/index.js";
import { Academy } from "../models/Academy.js";
import { getPlatformSettings } from "../services/platformSettings.js";
import { listProviderModels, resolveModel } from "../services/aiProvider.js";
import { alterEvalRunStore } from "../services/alterEvalRunStore.js";
import { loadAcademyForAi } from "../services/aiCredentials.js";
import { AiRunOverrideError, aiRunOverride, parseAiRunOverride, withAiRunOverride } from "../services/aiRunOverride.js";
import { logger } from "../log/logger.js";
import { runAlter } from "./alterTurnHandler.js";

export const evalRunsEnabled = (env = process.env) => env.ALTER_EVAL_RUNS === "on";
const canMeasure = (user) => ["owner", "admin", "manager"].includes(user?.auth);
const loadSet = (name) => (Object.prototype.hasOwnProperty.call(EVAL_CASE_SETS, String(name)) ? EVAL_CASE_SETS[name] : null);

const turn = inProcessTurn(runAlter);

export const liveRuns = createLiveRuns({
  loadSet,
  families: FAMILIES,
  store: alterEvalRunStore,
  // 회차가 모델·추론 강도를 정했으면(ai) 그 턴 안의 모든 모델 호출이 그 값을 쓴다.
  runTurn: ({ ai, ...args }) =>
    withAiRunOverride(ai, async () => {
      const out = await turn(args);
      const why = aiRunOverride()?.providerErrors || [];
      return out.error && why.length ? { ...out, error: `${out.error} (제공자: ${why.join(" / ")})` } : out;
    }),
  dailyCap: Number(process.env.ALTER_EVAL_DAILY_RUNS) || undefined,
});

/** 측정할 수 있는 학기인지: ALTER_EVAL_SCHOOL 말이 학교 이름에 들어 있어야 한다. */
const allowedSeason = async (academyId, seasonId, word = process.env.ALTER_EVAL_SCHOOL || "") => {
  if (!word.trim() || !/^[a-f0-9]{24}$/i.test(String(seasonId || ""))) return false;
  const season = await Season(academyId).findById(seasonId).select("schoolName").lean();
  return Boolean(season && String(season.schoolName || "").includes(word.trim()));
};

const guard = (req, res) => {
  if (!evalRunsEnabled()) {
    res.status(404).send({ message: "NOT_FOUND" });
    return false;
  }
  if (!canMeasure(req.user)) {
    res.status(403).send({ message: "PERMISSION_DENIED" });
    return false;
  }
  return true;
};

const fail = (res, err, where) => {
  if (err instanceof LiveRunError) return res.status(err.status).send({ message: err.code });
  if (err instanceof AiRunOverrideError) return res.status(400).send({ message: err.code });
  logger.error(`alter eval run ${where}: ${err?.message || err}`);
  return res.status(500).send({ message: "RUN_FAILED" });
};

export const startEvalRun = async (req, res) => {
  if (!guard(req, res)) return undefined;
  const { academyId } = req.user;
  const { season, set = "baseline", only, failedOnly, resume, model, effort, tools, tier, upper } = req.body || {};
  try {
    if (!resume && !(await allowedSeason(academyId, season))) return res.status(403).send({ message: "SCHOOL_NOT_ALLOWED" });
    // 모델을 정했으면 그 제공자 키가 있는지 먼저 본다(없으면 61문제가 모두 오류로 떨어지는 회차를 만들지 않게).
    const ai = resume ? null : parseAiRunOverride({ model, effort, tools, tier, upper });
    if (ai?.model) await withAiRunOverride(ai, () => loadAcademyForAi(academyId));
    const { view, finished } = await liveRuns.start({
      academyId,
      user: req.user,
      seasonId: season,
      set: String(set),
      only,
      failedOnly: failedOnly === true || failedOnly === "true",
      resume: resume ? String(resume) : "",
      ai,
    });
    finished.catch((err) => logger.error(`alter eval run: ${err?.message || err}`));
    return res.status(202).send({ run: view });
  } catch (err) {
    return fail(res, err, "start");
  }
};

export const getEvalRun = async (req, res) => {
  if (!guard(req, res)) return undefined;
  try {
    // detail=all: 모든 문제의 답(따로 채점하는 세션용). detail=1: 떨어진 문제만.
    const detail = req.query?.detail === "all" ? "all" : req.query?.detail === "1" || req.query?.detail === "true";
    return res.status(200).send({ run: await liveRuns.status({ academyId: req.user.academyId, id: req.params.id, detail }) });
  } catch (err) {
    return fail(res, err, "get");
  }
};

export const listEvalRuns = async (req, res) => {
  if (!guard(req, res)) return undefined;
  try {
    const rows = await alterEvalRunStore.recent(req.user.academyId);
    const runs = rows.map((doc) => {
      const { failures, ...view } = summaryView(doc);
      return { ...view, failed: failures.length };
    });
    return res.status(200).send({ runs });
  } catch (err) {
    return fail(res, err, "list");
  }
};

/**
 * GET /api/ai/alter/eval/models — 측정 회차가 model=·upper=로 고를 수 있는 모델 이름(#2179 승급 후보 고르기).
 * 학원 자체 키와 소유자 기본 키로 공급자에 모델 목록만 묻는다. 키는 돌려주지 않는다. 측정이 켜진 서버의 측정 관리자만.
 */
export const listEvalModels = async (req, res) => {
  if (!guard(req, res)) return undefined;
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId }, "+aiApiKey").lean();
    const platform = await getPlatformSettings();
    const keys = [
      { source: "academy", provider: academy?.aiProvider, apiKey: academy?.aiApiKey },
      { source: "platform", provider: platform?.aiProvider, apiKey: platform?.aiApiKey },
    ].filter((one) => one.provider && one.apiKey);
    const lists = await Promise.all(
      keys.map(async ({ source, provider, apiKey }) => {
        const models = await listProviderModels({ provider, apiKey }).catch((err) => ({ error: `HTTP ${err?.status || "?"}` }));
        if (!Array.isArray(models)) return { source, provider, models: [], ...models };
        return { source, provider, models: models.map((m) => (typeof m === "string" ? m : m?.id || m?.name)).filter(Boolean) };
      })
    );
    // 실제로 쓰는 키·공급자·모델(자체 키 / 소유자 기본 키 선택을 따른 것). 승급 표는 이 모델을 기준으로 본다.
    const used = await loadAcademyForAi(req.user.academyId);
    const effective = { source: used?.aiKeySource || "", provider: used?.aiProvider || "", model: resolveModel(used?.aiProvider, used?.aiModel) };
    return res.status(200).send({ academyModel: academy?.aiModel || "", effective, lists });
  } catch (err) {
    return fail(res, err, "models");
  }
};
