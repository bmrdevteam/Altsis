import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import bundle from "../../frontend/scripts/guideDocsBundle.js";
import { countStates, guideLocaleRows, hangulLines, needsWork, summaryLine } from "./guideLocales.mjs";

const { collectGuideDocs, guideSourceHash, isAlterGuideKey, normalizeGuideText, readSourceMark, withSourceMark } = bundle;
const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), "check-guide-locales.mjs");

/** 임시 저장소: { "documentation/INDEX.md": "글", … } */
const repoWith = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guide-locales-"));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
};
const mark = (source) => `<!-- guide-source-ko: sha256-${guideSourceHash(source)} -->\n`;

const KO_DOCS = "# 문서\n\n## 미리보기\n문서 메뉴에서 미리보기를 누릅니다.\n";
const KO_BOARDS = "# 보드\n\n보드 안내.\n";
const base = () => ({
  "documentation/INDEX.md": "# Altsis 공식 문서\n",
  "documentation/user-guide/docs.md": KO_DOCS,
  "documentation/user-guide/boards.md": KO_BOARDS,
  "documentation/getting-started/local-dev.md": "# 개발 환경\n",
  "documentation/api-reference/boards.md": "# 보드 API\n",
  "docs/manual.md": "# 매뉴얼\n",
});

test("한국어 묶음: 언어 폴더가 섞이지 않고, 영어가 없으면 언어판 묶음이 빈다", () => {
  const root = repoWith(base());
  const before = collectGuideDocs({ repoRoot: root });
  assert.deepEqual(before.localized, {});
  fs.mkdirSync(path.join(root, "documentation/en/user-guide"), { recursive: true });
  fs.writeFileSync(path.join(root, "documentation/en/user-guide/docs.md"), `${mark(KO_DOCS)}# Documents\n`);
  const after = collectGuideDocs({ repoRoot: root });
  assert.deepEqual(after.docs, before.docs);
  assert.deepEqual(Object.keys(after.docs), Object.keys(before.docs));
  assert.equal(Object.keys(after.docs).some((key) => key.startsWith("en/")), false);
  assert.deepEqual(after.localized, { en: { "user-guide/docs.md": "# Documents\n" } });
});

test("언어판도 같은 범위 규칙을 따른다: Alter 묶음에는 제품 안내만", () => {
  const files = base();
  for (const key of ["user-guide/docs.md", "getting-started/local-dev.md", "api-reference/boards.md"]) {
    files[`documentation/en/${key}`] = `${mark(files[`documentation/${key}`])}# EN ${key}\n`;
  }
  files["documentation/en/docs/manual.md"] = `${mark(files["docs/manual.md"])}# Manual\n`;
  const root = repoWith(files);
  const alter = collectGuideDocs({ repoRoot: root, only: isAlterGuideKey });
  assert.deepEqual(Object.keys(alter.docs).sort(), ["INDEX.md", "user-guide/boards.md", "user-guide/docs.md"]);
  assert.deepEqual(Object.keys(alter.localized.en), ["user-guide/docs.md"]);
  assert.deepEqual(alter.orphans, {});
  const screen = collectGuideDocs({ repoRoot: root, extraDocs: ["docs/manual.md"] });
  assert.deepEqual(Object.keys(screen.localized.en).sort(), ["api-reference/boards.md", "docs/manual.md", "getting-started/local-dev.md", "user-guide/docs.md"]);
  assert.equal(screen.localized.en["docs/manual.md"], "# Manual\n");
});

test("머리 줄은 묶음에 담기지 않고, 지문은 줄 끝·끝 공백·BOM 차이에 흔들리지 않는다", () => {
  assert.equal(normalizeGuideText("\uFEFF# 가\r\n\r\n나  \r\n\r\n\r\n"), "# 가\n\n나");
  assert.equal(guideSourceHash("# 가\n\n나\n"), guideSourceHash("\uFEFF# 가\r\n\r\n나 \t\r\n\n\n"));
  assert.notEqual(guideSourceHash("# 가\n\n나\n"), guideSourceHash("# 가\n\n다\n"));
  assert.notEqual(guideSourceHash("# 가\n나\n"), guideSourceHash("# 가\n\n나\n"));
  const hash = guideSourceHash("# 가\n");
  const stamped = withSourceMark("# A\n\nbody\n", hash);
  assert.deepEqual(readSourceMark(stamped), { hash, body: "# A\n\nbody\n" });
  assert.equal(withSourceMark(stamped, "0".repeat(16)), `<!-- guide-source-ko: sha256-${"0".repeat(16)} -->\n# A\n\nbody\n`);
  assert.deepEqual(readSourceMark("# A\n"), { hash: null, body: "# A\n" });
  assert.equal(readSourceMark(stamped.replace(/\n/g, "\r\n")).hash, hash);
});

test("상태: 없음·최신·뒤처짐·머리 줄 없음·짝 없음", () => {
  const files = base();
  files["documentation/en/user-guide/docs.md"] = `${mark(KO_DOCS)}# Documents\n`;
  files["documentation/en/user-guide/boards.md"] = "# Boards\n";
  files["documentation/en/user-guide/gone.md"] = `${mark("# 지워진 문서\n")}# Gone\n`;
  const root = repoWith(files);
  const state = () => Object.fromEntries(guideLocaleRows(collectGuideDocs({ repoRoot: root }), "en").map((row) => [row.key, row.state]));
  assert.deepEqual(state(), {
    "INDEX.md": "missing",
    "api-reference/boards.md": "missing",
    "getting-started/local-dev.md": "missing",
    "user-guide/boards.md": "unstamped",
    "user-guide/docs.md": "current",
    "user-guide/gone.md": "orphan",
  });
  // 끝 공백만 바뀐 한국어는 뒤처짐이 아니다. 글이 바뀌면 뒤처짐이다.
  fs.writeFileSync(path.join(root, "documentation/user-guide/docs.md"), KO_DOCS.replace(/\n/g, "  \r\n"));
  assert.equal(state()["user-guide/docs.md"], "current");
  fs.writeFileSync(path.join(root, "documentation/user-guide/docs.md"), KO_DOCS.replace("누릅니다", "고릅니다"));
  assert.equal(state()["user-guide/docs.md"], "stale");
  const rows = guideLocaleRows(collectGuideDocs({ repoRoot: root }), "en");
  assert.deepEqual(countStates(rows), { missing: 3, current: 0, stale: 1, unstamped: 1, orphan: 1 });
  assert.deepEqual(rows.filter(needsWork).map((row) => row.key), ["user-guide/boards.md", "user-guide/docs.md", "user-guide/gone.md"]);
  assert.match(summaryLine("en", rows), /한국어 5개 가운데 최신 0 · 뒤처짐 1 · 머리 줄 없음 1 · 없음 3, 짝 없는 en 문서 1/);
});

test("한글이 섞인 줄을 줄 번호와 함께 알린다", () => {
  assert.deepEqual(hangulLines("<!-- m -->\n# Documents\nOpen the 문서 menu.\nDone.\n"), [{ line: 3, text: "Open the 문서 menu." }]);
  assert.deepEqual(hangulLines("# Documents\n"), []);
});

/** 명령은 화면이 함께 담는 docs/ 문서도 읽는다. */
const cliRepo = () => repoWith({ ...base(), ...Object.fromEntries(bundle.SCREEN_EXTRA_DOCS.map((file) => [file, "# 매뉴얼\n"])) });
const run = (root, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8" });

test("명령: 영어가 없으면 통과, 뒤처짐은 경고로 통과하고 --strict에서만 실패, --stamp 뒤에는 최신", () => {
  const root = cliRepo();
  let out = run(root);
  assert.equal(out.status, 0);
  assert.match(out.stdout, /없음 7/);
  assert.doesNotMatch(out.stdout, /::(warning|error)/);
  assert.equal(run(root, "--strict").status, 0);

  const en = "documentation/en/user-guide/docs.md";
  fs.mkdirSync(path.join(root, path.dirname(en)), { recursive: true });
  fs.writeFileSync(path.join(root, en), "# Documents\nOpen the 문서 menu.\n");
  out = run(root);
  assert.equal(out.status, 0);
  assert.match(out.stdout, /머리 줄 없음 {2}documentation\/en\/user-guide\/docs\.md/);
  assert.match(out.stdout, /::warning file=documentation\/en\/user-guide\/docs\.md,line=2::/);
  assert.equal(run(root, "--strict").status, 1);

  out = run(root, "--stamp", en);
  assert.equal(out.status, 0);
  assert.equal(fs.readFileSync(path.join(root, en), "utf8"), `${mark(KO_DOCS)}# Documents\nOpen the 문서 menu.\n`);
  assert.match(run(root).stdout, /최신 {2}documentation\/en\/user-guide\/docs\.md/);
  assert.equal(run(root, "--strict").status, 0);

  fs.writeFileSync(path.join(root, "documentation/user-guide/docs.md"), `${KO_DOCS}\n## 인쇄\n새 절.\n`);
  out = run(root);
  assert.equal(out.status, 0);
  assert.match(out.stdout, /뒤처짐 {2}documentation\/en\/user-guide\/docs\.md — 한국어가 바뀌었습니다\. 바뀐 곳: git log -p -- documentation\/user-guide\/docs\.md/);
  assert.match(out.stdout, /::warning file=documentation\/en\/user-guide\/docs\.md::/);
  out = run(root, "--strict");
  assert.equal(out.status, 1);
  assert.match(out.stdout, /::error file=documentation\/en\/user-guide\/docs\.md::/);
  const json = JSON.parse(run(root, "--json").stdout);
  assert.equal(json.en.find((row) => row.key === "user-guide/docs.md").state, "stale");

  assert.equal(run(root, "--stamp", "documentation/user-guide/docs.md").status, 1);
  assert.equal(run(root, "--stamp", "documentation/en/user-guide/none.md").status, 1);
});

test("뒤처진 문서: git 기록에서 옮길 때의 한국어 커밋을 찾아 바뀐 곳을 보는 명령을 준다", () => {
  const root = cliRepo();
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: root, encoding: "utf8" });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "-m", "ko");
  const first = git("rev-parse", "HEAD").trim().slice(0, 10);
  const en = "documentation/en/user-guide/docs.md";
  fs.mkdirSync(path.join(root, path.dirname(en)), { recursive: true });
  fs.writeFileSync(path.join(root, en), `${mark(KO_DOCS)}# Documents\n`);
  fs.writeFileSync(path.join(root, "documentation/user-guide/docs.md"), `${KO_DOCS}\n## 인쇄\n`);
  git("add", "-A");
  git("commit", "-q", "-m", "ko 2");
  assert.match(run(root).stdout, new RegExp(`바뀐 곳: git diff ${first} -- documentation/user-guide/docs\\.md`));
});
