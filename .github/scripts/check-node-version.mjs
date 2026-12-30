#!/usr/bin/env node
/**
 * Node.js 버전 하나 검사. 저장소 뿌리에서 돈다: node .github/scripts/check-node-version.mjs
 * 규칙은 nodeVersion.mjs.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { checkDockerfile, checkDoc, checkSupport, checkWorkflow, majorOf } from "./nodeVersion.mjs";

/** 운영 화면 배포. 운영에 3.0을 올릴 때 setup-node를 함께 넣고 이 줄을 지운다. */
const LATER = new Set([".github/workflows/frontend-pipeline.yml"]);

const major = majorOf(fs.readFileSync(".nvmrc", "utf8"));
if (!major) {
  console.error(".nvmrc에는 Node.js 주 버전 숫자를 적어 주세요(예: 24).");
  process.exit(1);
}

const files = execFileSync("git", ["ls-files", "-z", "*Dockerfile", ".github/workflows", "*.md"], { encoding: "utf8" })
  .split("\0")
  .filter((file) => file && fs.existsSync(file));
const problems = files.flatMap((file) => {
  const text = fs.readFileSync(file, "utf8");
  if (file.endsWith("Dockerfile")) return checkDockerfile({ file, text, major });
  if (/\.ya?ml$/.test(file)) return LATER.has(file) ? [] : checkWorkflow({ file, text });
  // 지난 기록과 계획은 그때의 버전을 그대로 둔다.
  return /^(docs\/|documentation\/(en\/)?news\/)/.test(file) ? [] : checkDoc({ file, text, major });
});

const support = checkSupport({ major, today: new Date().toISOString().slice(0, 10) });
if (support.level === "warn") console.log(`::warning title=Node.js 지원 기간::${support.message}`);
if (support.level === "fail") problems.push(support.message);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Node.js 버전 검사 통과: ${major}, 모든 곳이 .nvmrc와 같음.`);
