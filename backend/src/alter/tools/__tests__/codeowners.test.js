import fs from "node:fs";
import path from "node:path";

// 쓰기 도구가 사람 리뷰 범위(CODEOWNERS) 밖에 생기지 않게 한다(#863 #865). 시험은 backend/에서 돈다.
const ROOT = path.join(process.cwd(), "..");
const SRC = path.join(process.cwd(), "src");

const owners = () =>
  fs
    .readFileSync(path.join(ROOT, ".github/CODEOWNERS"), "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const [pattern, ...who] = line.split(/\s+/);
      return { pattern, who };
    });

/** 이 저장소에서 쓰는 꼴만 본다: 뿌리부터의 폴더(/a/b/)나 파일(/a/b.js). */
const covers = (pattern, file) => {
  const rel = pattern.replace(/^\//, "");
  return rel.endsWith("/") ? file.startsWith(rel) : file === rel;
};

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" || entry.name === "node_modules" ? [] : walk(full);
    return /\.(js|mjs)$/.test(entry.name) && !/\.test\.js$/.test(entry.name) ? [full] : [];
  });

describe("CODEOWNERS(#863)", () => {
  test("줄마다 소유자가 있고, 적힌 코드 경로가 실제로 있다", () => {
    const rows = owners();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect([row.pattern, row.who.length > 0 && row.who.every((one) => one.startsWith("@"))]).toEqual([row.pattern, true]);
      expect(row.pattern.startsWith("/")).toBe(true);
      // 큰 파일 기준선·예외 파일(#864)은 그 검사가 들어오기 전엔 없을 수 있다.
      if (/file-size-(baseline|exceptions)\.json$/.test(row.pattern)) continue;
      expect([row.pattern, fs.existsSync(path.join(ROOT, row.pattern.replace(/^\//, "")))]).toEqual([row.pattern, true]);
    }
  });

  test("effect: \"write\"인 도구 파일은 모두 CODEOWNERS 범위 안에 있다", () => {
    const patterns = owners().map((row) => row.pattern);
    const writeTools = walk(SRC)
      .filter((file) => /effect:\s*["']write["']/.test(fs.readFileSync(file, "utf8")))
      .map((file) => path.relative(ROOT, file).split(path.sep).join("/"));
    expect(writeTools.length).toBeGreaterThanOrEqual(27);
    const outside = writeTools.filter((file) => !patterns.some((pattern) => covers(pattern, file)));
    expect(outside).toEqual([]);
  });

  test("권한 정책 폴더와 확인 카드 경로가 들어 있다", () => {
    const patterns = owners().map((row) => row.pattern);
    for (const must of [
      "/backend/src/alter/policy/",
      "/backend/src/alter/tools/defs/",
      "/backend/src/alter/tools/writeConfirm.js",
      "/backend/src/alter/tools/lib/controllerCall.js",
      "/backend/src/alter/skills/confirmationStore.js",
      "/.github/workflows/",
    ]) {
      expect(patterns).toContain(must);
    }
  });
});
