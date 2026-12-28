#!/usr/bin/env node
/**
 * 패키지 관리자 하나 검사(#2179). 저장소 뿌리에서 돈다: node .github/scripts/check-package-manager.mjs
 * 규칙은 packageManager.mjs.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { checkPackageDir } from "./packageManager.mjs";

const problems = [];
for (const dir of ["backend", "frontend", "e2e"]) {
  const files = execFileSync("git", ["ls-files", dir], { encoding: "utf8" })
    .split("\n")
    .filter((file) => file && !file.slice(dir.length + 1).includes("/"))
    .map((file) => file.slice(dir.length + 1));
  const packageJson = JSON.parse(fs.readFileSync(`${dir}/package.json`, "utf8"));
  const yarnLock = files.includes("yarn.lock") ? fs.readFileSync(`${dir}/yarn.lock`, "utf8").slice(0, 400) : null;
  problems.push(...checkPackageDir({ dir, packageJson, files, yarnLock }));
}
if (problems.length) {
  console.error(problems.join("\n"));
  console.error("백엔드·프론트엔드·화면 시험은 Yarn classic(yarn.lock) 하나로만 설치합니다: yarn install --frozen-lockfile");
  process.exit(1);
}
console.log("패키지 관리자 검사 통과: 폴더마다 잠금 파일 하나, packageManager와 형식이 같음.");
