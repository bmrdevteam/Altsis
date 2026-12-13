/**
 * npm run eval:routing -- --router=rules|model --split=dev|heldout [--json] [--check-baseline]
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
  if (router !== "rules") {
    // 모델 라우터 채점은 실제 모델을 부르므로 PR 검사에서 돌리지 않는다. 수동·야간 잡으로 붙인다(#871).
    console.error("모델 라우터 채점은 아직 없습니다. 규칙 라우터(--router=rules)만 채점합니다.");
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

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
