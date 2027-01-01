/**
 * /api/ai/alter/eval/cases·score — 측정 화면(관리자 개발 화면)이 돌릴 문제 목록과 채점.
 * 명령줄 도구(alter/eval/live/runCli.js)와 같은 묶음, 같은 채점기(qualityScore.checkCase)를 써서
 * 두 곳이 같은 문제를 같은 기준으로 잰다. 채점은 받은 결과만 보고 모델·DB를 부르지 않는다.
 */
import { EVAL_CASE_SETS } from "../alter/eval/live/cases/index.js";
import { FAMILIES } from "../alter/eval/live/cases/baseline.js";
import { checkCase, judgePacket, summarizeQuality } from "../alter/eval/live/qualityScore.js";
import { isOwnerOrAnySchoolManager } from "../utils/schoolManager.js";

const MAX_RUNS = 200;
const setOf = (name) => {
  const key = String(name || "haetsal");
  return Object.prototype.hasOwnProperty.call(EVAL_CASE_SETS, key) ? EVAL_CASE_SETS[key] : null;
};

export const listEvalCases = (req, res) => {
  if (!isOwnerOrAnySchoolManager(req.user)) return res.status(403).send({ message: "PERMISSION_DENIED" });
  const set = setOf(req.query?.set);
  if (!set) return res.status(404).send({ message: "CASES_NOT_FOUND" });
  return res.status(200).send({ cases: set.cases });
};

/**
 * POST { set, runs: [{ id, done, error, tokens, toolSteps, stop, now }] } → 문제별 검사·요약·판정 묶음.
 * 여러 턴 문제는 마지막 done과 턴 합(tokens·toolSteps)을 보낸다.
 */
export const scoreEvalRun = (req, res) => {
  if (!isOwnerOrAnySchoolManager(req.user)) return res.status(403).send({ message: "PERMISSION_DENIED" });
  const set = setOf(req.body?.set);
  if (!set) return res.status(404).send({ message: "CASES_NOT_FOUND" });
  const runs = Array.isArray(req.body?.runs) ? req.body.runs.slice(0, MAX_RUNS) : [];
  const byId = new Map(set.cases.map((c) => [c.id, c]));
  const results = [];
  for (const run of runs) {
    const testCase = byId.get(String(run?.id || ""));
    if (!testCase) continue;
    const input = {
      done: run.done && typeof run.done === "object" ? run.done : null,
      error: run.error ? String(run.error).slice(0, 300) : "",
      ...(Number.isFinite(run.tokens) ? { tokens: run.tokens } : {}),
      ...(Number.isFinite(run.toolSteps) ? { toolSteps: run.toolSteps } : {}),
      ...(run.stop ? { stop: String(run.stop).slice(0, 40) } : {}),
      ...(run.now ? { now: run.now } : {}),
    };
    const check = checkCase(testCase, input);
    results.push({ ...check, packet: judgePacket(testCase, { ...input, tools: check.tools }) });
  }
  return res.status(200).send({ results, summary: summarizeQuality(results, FAMILIES) });
};
