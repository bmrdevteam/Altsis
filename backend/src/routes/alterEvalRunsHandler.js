/**
 * /api/ai/alter/eval/runs — 시험 서버가 직접 돌리는 측정(alter/eval/live/serverLiveRun.js).
 *  POST { season, set, only?, failedOnly?, resume? } 시작 → 202 { run } (작은 요약)
 *  GET  /:id            요약: 통과 수·Alt·캐시 비율·실패 문제 id와 까닭(답 원문 없음, Actions 로그에 그대로 찍힘)
 *  GET  /:id?detail=1   떨어진 문제의 답·도구·카드까지(로그인한 관리자만)
 *  GET  /               최근 회차 요약 목록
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
import { alterEvalRunStore } from "../services/alterEvalRunStore.js";
import { logger } from "../log/logger.js";
import { runAlter } from "./alterTurnHandler.js";

export const evalRunsEnabled = (env = process.env) => env.ALTER_EVAL_RUNS === "on";
const canMeasure = (user) => ["owner", "admin", "manager"].includes(user?.auth);
const loadSet = (name) => (Object.prototype.hasOwnProperty.call(EVAL_CASE_SETS, String(name)) ? EVAL_CASE_SETS[name] : null);

export const liveRuns = createLiveRuns({
  loadSet,
  families: FAMILIES,
  store: alterEvalRunStore,
  runTurn: inProcessTurn(runAlter),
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
  logger.error(`alter eval run ${where}: ${err?.message || err}`);
  return res.status(500).send({ message: "RUN_FAILED" });
};

export const startEvalRun = async (req, res) => {
  if (!guard(req, res)) return undefined;
  const { academyId } = req.user;
  const { season, set = "baseline", only, failedOnly, resume } = req.body || {};
  try {
    if (!resume && !(await allowedSeason(academyId, season))) return res.status(403).send({ message: "SCHOOL_NOT_ALLOWED" });
    const { view, finished } = await liveRuns.start({
      academyId,
      user: req.user,
      seasonId: season,
      set: String(set),
      only,
      failedOnly: failedOnly === true || failedOnly === "true",
      resume: resume ? String(resume) : "",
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
    const detail = req.query?.detail === "1" || req.query?.detail === "true";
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
