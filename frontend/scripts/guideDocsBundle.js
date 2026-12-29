/**
 * 안내 문서 묶음의 규칙 한 곳. 화면 묶음(frontend/scripts/syncGuideDocs.js), Alter 묶음(backend/scripts/syncGuideDocs.js),
 * 뒤처짐 검사(.github/scripts/check-guide-locales.mjs)가 모두 이 파일을 부른다.
 * 프런트 빌드는 frontend/와 문서 폴더만 읽으므로 여기(frontend/scripts)에 둔다. 다른 패키지를 부르지 않는다(fs·path·crypto만).
 *
 * 자리: 한국어 문서가 원본이고 경로는 그대로다(documentation/<키>, 화면은 docs/…의 몇 개도 담는다).
 *       다른 언어판은 documentation/<언어>/<같은 키>에 둔다(예: documentation/en/user-guide/docs.md).
 * 짝:   묶음의 키는 언제나 한국어 문서의 키다. 한국어 짝이 없는 다른 언어 문서는 담지 않는다(검사가 알린다).
 *       다른 언어판이 없는 문서도 담지 않는다 — 읽는 쪽이 한국어로 물러선다.
 * 머리: 다른 언어 문서의 첫 줄은 「어느 한국어 내용을 보고 옮겼는지」다: <!-- guide-source-ko: sha256-<16자리> -->
 *       묶음에는 이 줄을 빼고 담는다.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

/** 한국어 말고 안내 문서를 둘 수 있는 언어. documentation/ 바로 아래 이 이름의 폴더는 한국어 묶음에 들어가지 않는다. */
const GUIDE_LOCALES = ["en"];

const DOCUMENTATION_DIR = "documentation";

/** 화면이 documentation/ 밖에서 함께 담는 문서(INDEX가 가리킨다). 저장소 뿌리 기준 경로가 곧 키다. */
const SCREEN_EXTRA_DOCS = ["docs/alt-board-form-manual.md", "docs/reservation-feature-design.md"];

/** Alter가 읽는 제품 안내의 범위. */
const GUIDE_BUNDLE_PREFIXES = ["INDEX.md", "user-guide/", "admin-guide/", "getting-started/"];

/** 개발자용 문서는 Alter의 제품 안내 답에 섞이지 않게 뺀다. */
const GUIDE_BUNDLE_EXCLUDE = ["getting-started/local-dev.md"];

const isAlterGuideKey = (key) =>
  !GUIDE_BUNDLE_EXCLUDE.includes(key) && GUIDE_BUNDLE_PREFIXES.some((prefix) => key === prefix || key.startsWith(prefix));

const SOURCE_MARK_RE = /^\uFEFF?<!--\s*guide-source-ko:\s*sha256-([0-9a-f]{16})\s*-->[ \t]*(?:\r?\n|$)/;

/** 줄 끝(CRLF)·줄 끝 공백·문서 끝 빈 줄·BOM의 차이는 내용이 바뀐 것으로 치지 않는다. */
const normalizeGuideText = (text) =>
  String(text || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n+$/, "");

/** 한국어 문서 내용의 지문(커밋이 아니라 내용에서 낸다 — 브랜치·체리픽을 넘어도 같다). */
const guideSourceHash = (text) => crypto.createHash("sha256").update(normalizeGuideText(text), "utf8").digest("hex").slice(0, 16);

/** 다른 언어 문서 → { hash: 머리에 적힌 지문 또는 null, body: 머리 줄을 뺀 글 }. */
const readSourceMark = (text) => {
  const raw = String(text || "");
  const match = SOURCE_MARK_RE.exec(raw);
  return match ? { hash: match[1], body: raw.slice(match[0].length) } : { hash: null, body: raw };
};

/** 머리 줄을 새 지문으로 적는다(있으면 바꾸고 없으면 맨 위에 더한다). 본문은 그대로다. */
const withSourceMark = (text, hash) => `<!-- guide-source-ko: sha256-${hash} -->\n${readSourceMark(text).body}`;

const toKey = (baseDir, abs) => path.relative(baseDir, abs).split(path.sep).join("/");

function walkMarkdown(dir, baseDir, acc, { skipTopDirs = [], only = () => true } = {}) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (dir === baseDir && skipTopDirs.includes(entry.name)) continue;
      walkMarkdown(abs, baseDir, acc, { skipTopDirs, only });
      continue;
    }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".md")) continue;
    const key = toKey(baseDir, abs);
    if (!only(key)) continue;
    acc[key] = fs.readFileSync(abs, "utf8");
  }
}

/** 다른 언어판 파일의 자리(저장소 뿌리 기준). */
const localizedPath = (locale, key) => `${DOCUMENTATION_DIR}/${locale}/${key}`;

/** 한국어 원본 파일의 자리(저장소 뿌리 기준). docs/… 같은 덧붙인 문서는 키가 곧 경로다. */
const sourcePath = (key, extraDocs = []) => (extraDocs.includes(key) ? key : `${DOCUMENTATION_DIR}/${key}`);

/**
 * @param {{ repoRoot: string, only?: (key: string) => boolean, extraDocs?: string[] }} opts
 *   only: 담을 키(Alter 묶음은 isAlterGuideKey). extraDocs: documentation/ 밖에서 함께 담을 문서(저장소 뿌리 기준 경로가 곧 키).
 * @returns {{
 *   docs: Record<string, string>,                       한국어 문서(키 → 글). 순서는 폴더를 읽은 순서 그대로다.
 *   localized: Record<string, Record<string, string>>,  언어 → (키 → 머리 줄을 뺀 글). 그 언어판이 있는 문서만.
 *   marks: Record<string, Record<string, string|null>>, 언어 → (키 → 머리에 적힌 지문)
 *   orphans: Record<string, string[]>,                  언어 → 한국어 짝이 없는 문서 키
 * }}
 */
function collectGuideDocs({ repoRoot, only = () => true, extraDocs = [] }) {
  const documentationDir = path.join(repoRoot, DOCUMENTATION_DIR);
  if (!fs.existsSync(documentationDir)) throw new Error(`documentation/ not found at ${documentationDir}`);

  const docs = {};
  walkMarkdown(documentationDir, documentationDir, docs, { skipTopDirs: GUIDE_LOCALES, only });
  for (const key of extraDocs) {
    const abs = path.join(repoRoot, key);
    if (!fs.existsSync(abs)) throw new Error(`extra guide file missing: ${key}`);
    docs[key] = fs.readFileSync(abs, "utf8");
  }

  const localized = {};
  const marks = {};
  const orphans = {};
  for (const locale of GUIDE_LOCALES) {
    const localeDir = path.join(documentationDir, locale);
    if (!fs.existsSync(localeDir)) continue;
    const found = {};
    walkMarkdown(localeDir, localeDir, found, { only: (key) => extraDocs.includes(key) || only(key) });
    for (const key of Object.keys(docs)) {
      if (found[key] === undefined) continue;
      const { hash, body } = readSourceMark(found[key]);
      (localized[locale] ||= {})[key] = body;
      (marks[locale] ||= {})[key] = hash;
    }
    const lost = Object.keys(found).filter((key) => docs[key] === undefined).sort();
    if (lost.length) orphans[locale] = lost;
  }
  return { docs, localized, marks, orphans };
}

module.exports = {
  DOCUMENTATION_DIR,
  GUIDE_LOCALES,
  SCREEN_EXTRA_DOCS,
  GUIDE_BUNDLE_PREFIXES,
  GUIDE_BUNDLE_EXCLUDE,
  isAlterGuideKey,
  normalizeGuideText,
  guideSourceHash,
  readSourceMark,
  withSourceMark,
  localizedPath,
  sourcePath,
  collectGuideDocs,
};
