/**
 * 격리 계산의 일꾼 스레드(services/codeSandbox.js가 한 번 쓰고 버린다). QuickJS(WASM) 안에서만 코드를 돌린다.
 * 그 안에는 자바스크립트 기본 객체와 아래에서 넣은 값(MESSAGE)·print뿐이다: 네트워크·파일·프로세스·시계 밖의 것은 없다.
 */
import { parentPort, workerData } from "node:worker_threads";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { bareNewlinesEscaped, errorText } from "./codeSandboxText.js";
import { newQuickJSWASMModuleFromVariant, shouldInterruptAfterDeadline } from "quickjs-emscripten-core";

const { code, message, files, deadlineMs, memoryBytes, maxOutput } = workerData || {};

const show = `(value) => typeof value === "string" ? value : value === undefined ? "undefined" : JSON.stringify(value, (key, v) => typeof v === "bigint" ? String(v) : v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)`;

const main = async () => {
  const quick = await newQuickJSWASMModuleFromVariant(variant.default || variant);
  const runtime = quick.newRuntime();
  runtime.setMemoryLimit(memoryBytes);
  runtime.setMaxStackSize(512 * 1024);
  runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + deadlineMs));
  const vm = runtime.newContext();
  let out = "";
  let cut = false;
  const print = vm.newFunction("print", (...args) => {
    const line = `${args.map((arg) => vm.getString(arg)).join(" ")}\n`;
    if (out.length + line.length > maxOutput) cut = true;
    out = (out + line).slice(0, maxOutput);
  });
  vm.setProp(vm.global, "__print", print);
  const given = vm.newString(message);
  vm.setProp(vm.global, "MESSAGE", given);
  vm.setProp(vm.global, "__files", vm.newString(files));
  const ready = vm.evalCode(`{ const show = ${show}; const out = __print; globalThis.FILES = JSON.parse(__files); delete globalThis.__print; delete globalThis.__files; globalThis.print = (...xs) => out(...xs.map(show)); globalThis.console = { log: globalThis.print }; }`);
  if (ready.error) throw new Error("SANDBOX_SETUP");
  const run = (source) => vm.evalCode(`"use strict";void 0;${source}`, "calc.js");
  let ran = run(code);
  // 문법 오류는 한 줄도 돌기 전에 나므로 고친 글로 다시 돌려도 두 번 실행되지 않는다.
  if (ran.error && vm.dump(ran.error)?.name === "SyntaxError") {
    const repaired = bareNewlinesEscaped(code);
    const again = repaired === code ? null : run(repaired);
    if (again && !(again.error && vm.dump(again.error)?.name === "SyntaxError")) ran = again;
  }
  if (ran.error) {
    const error = vm.dump(ran.error);
    return { error: errorText(error, code), output: out, cut };
  }
  // 찍지 않고 값만 적고 끝낸 코드는 그 마지막 값을 낸다.
  if (!out) {
    const last = vm.dump(ran.value);
    if (last !== undefined && last !== null && typeof last !== "function") out = (typeof last === "string" ? last : JSON.stringify(last) || "").slice(0, maxOutput);
  }
  return { output: out, cut };
};

// 일꾼 스레드로 띄웠을 때만 돈다(불러오기 검사 scripts/checkImports.mjs는 그냥 읽기만 한다).
if (parentPort) {
  main().then(
    (result) => parentPort.postMessage(result),
    () => parentPort.postMessage({ error: "SANDBOX_FAILED", output: "" })
  );
}
