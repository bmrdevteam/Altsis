/**
 * 공통 로더를 부르는 파일이 그 이름을 가져오는지 본다.
 * ESM은 가져오지 않은 이름을 불러도 파일을 읽을 때 실패하지 않고 그 요청이 올 때에야 ReferenceError가 난다.
 * 브랜치를 합치며 가져오기 줄이 빠진 적이 있다(liveFormBoard, test-backend).
 */
import fs from "fs";
import path from "path";

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name === "__tests__" ? [] : walk(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param {string} srcDir 살펴볼 폴더(예: backend/src)
 * @param {string} moduleFile 이름을 내보내는 파일 이름(예: "livePostBoard.js")
 * @param {string[]} names 부르면 반드시 가져와야 하는 이름
 * @returns {string[]} "상대 경로: 이름" 목록. 비어 있어야 한다.
 */
export const callsWithoutImport = (srcDir, moduleFile, names) => {
  const fromModule = new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*["'][^"']*${escape(moduleFile)}["']`, "g");
  const missing = [];
  for (const file of walk(srcDir)) {
    if (path.basename(file) === moduleFile) continue;
    const text = fs.readFileSync(file, "utf8");
    const imported = [...text.matchAll(fromModule)].flatMap((m) =>
      m[1].split(",").map((name) => name.trim().split(/\s+as\s+/).pop())
    );
    for (const name of names) {
      // 같은 이름을 그 파일 안에서 따로 만든 것(지역 함수)은 다른 것이라 넘어간다.
      const definedHere = new RegExp(`(?:const|let|function)\\s+${escape(name)}\\b`).test(text);
      if (new RegExp(`\\b${escape(name)}\\(`).test(text) && !imported.includes(name) && !definedHere) {
        missing.push(`${path.relative(srcDir, file)}: ${name}`);
      }
    }
  }
  return missing;
};
