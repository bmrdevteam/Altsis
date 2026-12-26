/**
 * 화면의 타입스크립트 파일을 노드에서 그대로 읽는다. 시트 엔진(Univer)은 ES 모듈로만 온전히 돌아 jest로 시험할 수 없다.
 *   node --import ./scripts/tsLoader.mjs --test scripts/sheetEngine.test.mjs
 */
import fs from "node:fs";
import { register } from "node:module";
import { fileURLToPath } from "node:url";
import { isMainThread } from "node:worker_threads";
import ts from "typescript";

/** 엔진 묶음은 ES 모듈인데 package.json에 그렇게 적혀 있지 않다. */
const ENGINE = /\/@univerjs\/[^/]+\/lib\/es\//;

/** 묶는 도구처럼, exports 없이 module만 적은 패키지는 그 파일을 쓴다(opentype.js). */
const bundlerFile = (url) => {
  const [root] = /^file:.*\/node_modules\/(@[^/]+\/)?[^/]+\//.exec(url) ?? [];
  if (!root) return null;
  const { exports, module } = JSON.parse(fs.readFileSync(new URL("package.json", root), "utf8"));
  return !exports && module && !ENGINE.test(url) ? { url: new URL(module, root).href, format: "module" } : null;
};

export const resolve = async (specifier, context, next) => {
  if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts")) {
    const file = new URL(`${specifier}.ts`, context.parentURL);
    if (fs.existsSync(file)) return { url: file.href, format: "module", shortCircuit: true };
  }
  const found = await next(specifier, context);
  return ENGINE.test(context.parentURL ?? "") ? { ...found, ...bundlerFile(found.url) } : found;
};

export const load = async (url, context, next) => {
  if (url.endsWith(".ts")) {
    const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  }
  return next(url, ENGINE.test(url) ? { ...context, format: "module" } : context);
};

// 고리는 따로 도는 스레드에서 이 파일을 다시 읽는다. 거기서는 함수만 쓴다.
if (isMainThread) register(import.meta.url);
