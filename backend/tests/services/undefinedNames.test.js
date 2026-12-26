/**
 * 정의하지 않은 이름을 쓰는 코드가 없게 한다(#2647).
 * 「다시 내기」 가지에서만 만든 respondentFields를 「사전 등록」 가지가 써서 예약 활동 제출이 모두 멈췄다.
 * 그 가지를 지나는 시험이 없으면 아무도 몰랐다. 오류 응답 길에 숨은 같은 잘못도 있었다(re.status, FIELD_INVALID(email)).
 * 파일마다 문법 나무를 읽어 선언도 import도 없는 이름(전역 제외)을 찾는다.
 */
import fs from "fs";
import path from "path";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";

const traverse = traverseModule.default || traverseModule;
const SRC = path.resolve("src");
const NODE_GLOBALS = ["process", "Buffer", "global", "crypto", "WebAssembly", "fetch", "structuredClone"];
const known = new Set([...Object.getOwnPropertyNames(globalThis), ...NODE_GLOBALS, "undefined", "arguments"]);

const jsFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : jsFiles(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });

/** 다른 시험(alterDeps)이 잠깐 만들었다 지우는 파일은 목록에 있어도 읽을 때 없을 수 있다. */
const readIfThere = (file) => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return "";
    throw err;
  }
};

test("backend/src에 정의하지 않은 이름이 없다", () => {
  const found = [];
  for (const file of jsFiles(SRC)) {
    const ast = parse(readIfThere(file), { sourceType: "module", plugins: ["importAttributes"] });
    traverse(ast, {
      Program(program) {
        for (const name of Object.keys(program.scope.globals)) if (!known.has(name)) found.push(`${path.relative(SRC, file)}: ${name}`);
      },
    });
  }
  expect(found).toEqual([]);
});
