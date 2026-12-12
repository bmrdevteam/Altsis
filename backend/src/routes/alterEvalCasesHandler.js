/**
 * GET /api/ai/alter/eval/cases — 측정 화면(관리자 개발 화면)이 돌릴 문제 목록.
 * 명령줄 도구(alter/eval/live/runCli.js)와 같은 묶음을 써서 두 곳이 같은 문제를 잰다.
 */
import { EVAL_CASE_SETS } from "../alter/eval/live/cases/index.js";

export const listEvalCases = (req, res) => {
  if (!["owner", "admin", "manager"].includes(req.user?.auth)) {
    return res.status(403).send({ message: "PERMISSION_DENIED" });
  }
  const name = String(req.query?.set || "haetsal");
  const set = Object.prototype.hasOwnProperty.call(EVAL_CASE_SETS, name) ? EVAL_CASE_SETS[name] : null;
  if (!set) return res.status(404).send({ message: "CASES_NOT_FOUND" });
  return res.status(200).send({ cases: set.cases });
};
