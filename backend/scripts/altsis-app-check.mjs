#!/usr/bin/env node
/**
 * 로컬 HTML과 매니페스트를 altAppCheck로 검사한다. 서버와 DB는 쓰지 않는다.
 *
 * node backend/scripts/altsis-app-check.mjs <index.html|폴더> [매니페스트.json] [--json]
 */
import fs from "fs";
import path from "path";
import { collectionsFromManifest, formatReview, reviewLocalHtml } from "../src/services/altAppKit.js";

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    fail("매니페스트를 읽지 못했습니다.");
  }
  return null;
}

function resolveInputs(target, manifestArg) {
  const given = path.resolve(target);
  let htmlPath = given;
  let manifestPath = manifestArg ? path.resolve(manifestArg) : "";
  if (!fs.existsSync(given)) fail("파일을 찾지 못했습니다.");
  if (fs.statSync(given).isDirectory()) {
    if (manifestArg) fail("폴더를 검사할 때는 매니페스트 인자를 쓰지 않습니다.");
    htmlPath = path.join(given, "index.html");
    const alongside = path.join(given, "altsis-app.json");
    if (!fs.existsSync(htmlPath)) fail("index.html을 찾지 못했습니다.");
    manifestPath = fs.existsSync(alongside) ? alongside : "";
  }
  let html = "";
  try {
    html = fs.readFileSync(htmlPath, "utf8");
  } catch {
    fail("HTML을 읽지 못했습니다.");
  }
  const collections = manifestPath ? collectionsFromManifest(readJson(manifestPath)) : null;
  return { html, collections };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const rest = args.filter((arg) => arg !== "--json");
  if (rest.length < 1 || rest.length > 2 || rest.some((arg) => arg.startsWith("-"))) {
    fail("사용법: node backend/scripts/altsis-app-check.mjs <index.html|폴더> [매니페스트.json] [--json]");
  }
  const { html, collections } = resolveInputs(rest[0], rest[1] || "");
  const reviewed = reviewLocalHtml(html, collections);
  if (json) {
    process.stdout.write(`${JSON.stringify({ ok: reviewed.errors.length === 0, ...reviewed })}\n`);
  } else {
    process.stdout.write(formatReview(reviewed));
  }
  process.exit(reviewed.errors.length ? 1 : 0);
}

main();
