/**
 * 기준 앱과 기록된 HTML을 같은 검사기로 센다. 모델을 호출하지 않는다.
 */
import fs from "fs";
import path from "path";
import { CANNED_APPS } from "./altAppCanned.js";
import { CHECK_RULES } from "./altAppRules.js";
import { APP_TEMPLATES } from "./altAppTemplates.js";
import { collectionsFromManifest, reviewLocalHtml } from "./altAppKit.js";

function readText(file) {
  return fs.readFileSync(file, "utf8");
}

export function referenceApps(repoRoot) {
  const apps = [];
  for (const [id, app] of Object.entries(CANNED_APPS)) {
    apps.push({ name: `canned:${id}`, html: app.html, collections: app.dataNeeds });
  }
  for (const [id, app] of Object.entries(APP_TEMPLATES)) {
    apps.push({ name: `template:${id}`, html: app.html, collections: app.collections });
    const example = path.join(repoRoot, "docs/alt-app/examples", `${id}.html`);
    if (fs.existsSync(example)) {
      apps.push({
        name: `example:${id}`,
        html: readText(example),
        collections: app.collections,
      });
    }
  }
  const starterHtml = path.join(repoRoot, "docs/alt-app/starter/index.html");
  const starterManifest = path.join(repoRoot, "docs/alt-app/starter/altsis-app.json");
  apps.push({
    name: "starter",
    html: readText(starterHtml),
    collections: collectionsFromManifest(JSON.parse(readText(starterManifest))),
  });
  return apps;
}

export function appsFromDir(dir) {
  const root = path.resolve(dir);
  const entries = fs.readdirSync(root, { withFileTypes: true });
  const apps = [];
  const take = (name, htmlPath, manifestPath) => {
    apps.push({
      name,
      html: readText(htmlPath),
      collections: manifestPath ? collectionsFromManifest(JSON.parse(readText(manifestPath))) : null,
    });
  };
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
    const base = entry.name.slice(0, -5);
    const sibling = path.join(root, `${base}.json`);
    const shared = path.join(root, "altsis-app.json");
    const manifest = fs.existsSync(sibling) ? sibling : (fs.existsSync(shared) ? shared : "");
    take(entry.name, path.join(root, entry.name), manifest);
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const htmlPath = path.join(root, entry.name, "index.html");
    if (!fs.existsSync(htmlPath)) continue;
    const manifest = path.join(root, entry.name, "altsis-app.json");
    take(entry.name, htmlPath, fs.existsSync(manifest) ? manifest : "");
  }
  return apps;
}

export function appsFromRecorded(value) {
  const list = Array.isArray(value) ? value : value?.apps;
  if (!Array.isArray(list)) {
    const error = new Error("기록 파일 형식이 올바르지 않습니다.");
    error.code = "USAGE";
    throw error;
  }
  return list.map((item, index) => ({
    name: sanitizeName(item?.name, index),
    html: typeof item?.html === "string" ? item.html : "",
    collections: collectionsFromManifest(item),
  }));
}

function sanitizeName(name, index) {
  const text = String(name || "").replace(/[\r\n]/g, " ").slice(0, 80).trim();
  return text || `recorded-${index + 1}`;
}

export function reviewApps(apps) {
  return apps.map((app) => ({
    name: app.name,
    ...reviewLocalHtml(app.html, app.collections),
  }));
}

export function summarizeReviews(reviewed) {
  const hits = new Map();
  const rules = CHECK_RULES.map((rule) => {
    hits.set(rule.id, new Set());
    return { id: rule.id, pass: 0, block: 0, warn: 0 };
  });
  const byId = new Map(rules.map((row) => [row.id, row]));
  let passedApps = 0;
  let blockedApps = 0;
  let warnedApps = 0;
  const blocked = [];
  reviewed.forEach((app, index) => {
    if (app.errors.length) {
      blockedApps += 1;
      blocked.push(app.name);
    } else {
      passedApps += 1;
    }
    if (app.warnings.length) warnedApps += 1;
    for (const item of app.errors) addHit(rules, byId, hits, item.rule, index, "block");
    for (const item of app.warnings) addHit(rules, byId, hits, item.rule, index, "warn");
  });
  for (const row of rules) {
    row.pass = reviewed.length - (hits.get(row.id)?.size || 0);
  }
  return {
    apps: reviewed.length,
    passedApps,
    blockedApps,
    warnedApps,
    rules,
    blocked,
  };
}

function addHit(rules, byId, hits, rule, index, field) {
  if (!byId.has(rule)) {
    const row = { id: rule, pass: 0, block: 0, warn: 0 };
    rules.push(row);
    byId.set(rule, row);
    hits.set(rule, new Set());
  }
  byId.get(rule)[field] += 1;
  hits.get(rule).add(index);
}

export function formatSummary(summary) {
  const lines = [
    `앱 ${summary.apps}개. 통과 ${summary.passedApps}개. 막힌 앱 ${summary.blockedApps}개. 경고가 있는 앱 ${summary.warnedApps}개.`,
    "규칙별 통과, 막힘, 경고",
  ];
  const rows = summary.rules.slice();
  for (const row of rows) {
    lines.push(`${row.id} 통과 ${row.pass} 막힘 ${row.block} 경고 ${row.warn}`);
  }
  if (summary.blocked.length) {
    lines.push("막힌 앱");
    lines.push(...summary.blocked);
  }
  return `${lines.join("\n")}\n`;
}
