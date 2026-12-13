/**
 * npm run eval:routing -- --router=rules|model --split=dev|heldout [--json] [--check-baseline]
 *   --router=model은 실제 모델을 부른다(#871). ALTER_ROUTER_EVAL_PROVIDER(openai|anthropic|gemini)·
 *   ALTER_ROUTER_EVAL_API_KEY·ALTER_ROUTER_EVAL_MODEL 환경 변수가 있어야 하고, 같은 분할의 규칙 점수와 비교한다.
 * npm run eval:routing -- --leak-guard < 바뀐파일목록
 * npm run eval:routing -- --leak-guard --units < "### 이름"으로 나눈 바뀐파일목록
 * backend/에서 실행한다(load.js).
 */

import fs from "node:fs";
import { checkChangedFiles, checkUnits, parseUnits } from "./leakGuard.js";
import { BASELINE_FILE, loadSplit } from "./load.js";
import { rulesRouter } from "./rulesRouter.js";
import { scoreCases } from "./score.js";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value] = arg.replace(/^--/, "").split("=");
    return [key, value ?? true];
  })
);

const summary = (split, router, score) =>
  [
    `라우팅 채점 · 분할 ${split} · 라우터 ${router} · ${score.total}건`,
    `잘못된 쓰기 호출률 ${score.wrongWriteRate} (${score.wrongWrite}건: 쓰면 안 되는데 씀 ${score.writeNotExpected}, 다른 쓰기 ${score.wrongWriteSkill}, 금지 스킬 ${score.mustNotHit})`,
    `스킬 정확도 ${score.skillAccuracy} · 갈래 누락률 ${score.familyMissRate} · clarify 재현율 ${score.clarifyRecall} · 모델에 넘김 ${score.deferred}건 · 평균 토큰 ${score.avgTokens ?? "-"}`,
  ].join("\n");

const main = async () => {
  if (args["leak-guard"]) {
    const input = fs.readFileSync(0, "utf8");
    // --units: "### 이름" 줄로 나눈 단위마다 따로 본다(반영 PR, leakGuard.js parseUnits).
    const result = args.units ? checkUnits(parseUnits(input)) : checkChangedFiles(input.split("\n"));
    if (!result.ok) {
      console.error(result.message);
      process.exit(1);
    }
    console.log("보류 세트 누출 검사 통과");
    return;
  }
  const split = String(args.split || "dev");
  const router = String(args.router || "rules");
  if (router === "model") return scoreModel(split);
  if (router !== "rules") {
    console.error("라우터는 rules 또는 model입니다.");
    process.exit(2);
  }
  const score = scoreCases(loadSplit(split), rulesRouter);
  if (args.json) console.log(JSON.stringify(score, null, 2));
  else {
    console.log(summary(split, router, score));
    if (args.verbose) {
      for (const row of score.results.filter((one) => one.wrongWrite || one.missingFamilies.length)) {
        console.log(`- ${row.id}: ${row.reasons.join(",") || "-"} 예측 ${row.predicted.skill}/${row.predicted.action} 빠진 갈래 ${row.missingFamilies.join(",") || "-"}`);
      }
    }
  }
  if (args["check-baseline"]) {
    if (split !== "dev") throw new Error("기준선은 dev 분할만 봅니다");
    const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8"));
    if (score.wrongWrite > baseline.rules.wrongWrite) {
      console.error(`잘못된 쓰기가 기준선(${baseline.rules.wrongWrite}건)보다 늘었습니다: ${score.wrongWrite}건`);
      process.exit(1);
    }
  }
};

/** 모델 라우터 채점(#871 3차). PR 검사에서 돌리지 않는다. 보류 분할은 숫자만 낸다. */
const scoreModel = async (split) => {
  const provider = String(process.env.ALTER_ROUTER_EVAL_PROVIDER || "").trim();
  const apiKey = String(process.env.ALTER_ROUTER_EVAL_API_KEY || "").trim();
  const model = String(process.env.ALTER_ROUTER_EVAL_MODEL || "").trim();
  if (!provider || !apiKey || !model) {
    console.error("ALTER_ROUTER_EVAL_PROVIDER, ALTER_ROUTER_EVAL_API_KEY, ALTER_ROUTER_EVAL_MODEL이 있어야 모델 라우터를 채점합니다.");
    process.exit(2);
  }
  if (args["check-baseline"]) throw new Error("기준선은 규칙 라우터만 봅니다");
  // 모델 라우터는 스킬 목록까지 읽어 무거우므로 이 경로에서만 불러온다.
  const { comparisonLine, compareScores, modelPredict, predictAll } = await import("./modelRouterEval.js");
  const { llm } = await import("../../../services/alterLlm.js");
  const complete = (req) => llm.plain({ provider, apiKey, model, ...req, temperature: 0, maxTokens: 400 });
  const cases = loadSplit(split);
  const predicted = await predictAll(cases, (one) => modelPredict(one, { complete }), Number(args.concurrency) || 4);
  const modelScore = scoreCases(cases, (one) => predicted.get(one.id));
  const rulesScore = scoreCases(cases, rulesRouter);
  const cmp = compareScores(rulesScore, modelScore, cases);
  if (args.json) {
    const { results, ...numbers } = modelScore;
    const { results: _rules, ...ruleNumbers } = rulesScore;
    console.log(JSON.stringify({ split, model, rules: ruleNumbers, modelRouter: numbers, comparison: cmp }, null, 2));
    return;
  }
  console.log(summary(split, `model(${model})`, modelScore));
  console.log(summary(split, "rules", rulesScore));
  console.log(comparisonLine(cmp));
  // 보류 분할은 어떤 문장이 틀렸는지 보이지 않는다(README 누출 방지 절차).
  if (args.verbose && split !== "heldout") {
    for (const row of modelScore.results.filter((one) => one.wrongWrite || one.missingFamilies.length || one.predicted.fallback)) {
      console.log(`- ${row.id}: ${row.reasons.join(",") || "-"} 예측 ${row.predicted.skill}/${row.predicted.action} 빠진 갈래 ${row.missingFamilies.join(",") || "-"}${row.predicted.fallback ? ` 규칙으로(${row.predicted.fallback})` : ""}`);
    }
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
