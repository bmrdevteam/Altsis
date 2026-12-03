#!/usr/bin/env node
/**
 * 기준 앱, 선택 폴더, 기록된 HTML을 검사해 규칙별 통과/막힘/경고를 센다.
 * 모델을 호출하지 않는다. 기록 파일은 [{ name, html, collections }] 이다.
 *
 * node backend/scripts/evalAppStudio.js [--dir 폴더] [--recorded 파일.json] [--json]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  appsFromDir,
  appsFromRecorded,
  formatSummary,
  referenceApps,
  reviewApps,
  summarizeReviews,
} from "../src/services/altAppEval.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  let dir = "";
  let recorded = "";
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--json") continue;
    if (arg === "--dir") {
      dir = args[i + 1] || "";
      i += 1;
      if (!dir || dir.startsWith("-")) fail("사용법: --dir 폴더");
      continue;
    }
    if (arg === "--recorded") {
      recorded = args[i + 1] || "";
      i += 1;
      if (!recorded || recorded.startsWith("-")) fail("사용법: --recorded 파일.json");
      continue;
    }
    fail("사용법: node backend/scripts/evalAppStudio.js [--dir 폴더] [--recorded 파일.json] [--json]");
  }

  let apps = [];
  try {
    apps = referenceApps(repoRoot);
  } catch {
    fail("기준 앱을 읽지 못했습니다.");
  }
  if (dir) {
    try {
      apps = apps.concat(appsFromDir(dir));
    } catch {
      fail("폴더를 읽지 못했습니다.");
    }
  }
  if (recorded) {
    try {
      const parsed = JSON.parse(fs.readFileSync(recorded, "utf8"));
      apps = apps.concat(appsFromRecorded(parsed));
    } catch (error) {
      if (error?.code === "USAGE") fail(error.message);
      fail("기록 파일을 읽지 못했습니다.");
    }
  }
  const summary = summarizeReviews(reviewApps(apps));
  if (json) process.stdout.write(`${JSON.stringify(summary)}\n`);
  else process.stdout.write(formatSummary(summary));
}

main();
