/**
 * 모델이 쓴 짧은 계산 코드를 격리해서 돌린다(alter/tools/defs/runCode.tool.js).
 *
 * 울타리는 둘이다. 코드는 QuickJS(WASM) 안에서만 돌아 Node 객체에 닿지 못하고(네트워크·파일·환경 변수 없음), 그 QuickJS는
 * 한 번 쓰고 버리는 일꾼 스레드에서 돌아 무한 반복이 서버를 붙잡지 못한다. 시간·메모리·출력 길이·동시 실행 수에 상한이 있다.
 */
import { Worker } from "node:worker_threads";

export const CODE_DEADLINE_MS = 3000;
export const CODE_OUTPUT_MAX = 8000;
const MEMORY_BYTES = 32 * 1024 * 1024;
const START_ROOM_MS = 2000;
const MAX_RUNNING = 4;
let running = 0;

/**
 * @param {{ code: string, message?: string, files?: Array<{ name: string, text: string }>, deadlineMs?: number }} args
 *   message·files: 코드 안에서 MESSAGE·FILES로 읽는 값
 * @returns {Promise<{ output: string, cut?: boolean, error?: string }>} error: 코드 오류 글, "TIMEOUT", "BUSY", "SANDBOX_FAILED"
 */
export const runSandboxedCode = async ({ code, message = "", files = [], deadlineMs = CODE_DEADLINE_MS }) => {
  if (running >= MAX_RUNNING) return { output: "", error: "BUSY" };
  running += 1;
  let worker = null;
  let timer = null;
  try {
    return await new Promise((resolve) => {
      worker = new Worker(new URL("./codeSandboxWorker.js", import.meta.url), {
        workerData: { code: String(code), message: String(message), files: JSON.stringify((files || []).map(({ name, text }) => ({ name, text }))), deadlineMs, memoryBytes: MEMORY_BYTES, maxOutput: CODE_OUTPUT_MAX },
        env: {},
        execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: 128 },
      });
      timer = setTimeout(() => resolve({ output: "", error: "TIMEOUT" }), deadlineMs + START_ROOM_MS);
      worker.once("message", (result) => resolve(/interrupted/i.test(result?.error || "") ? { ...result, error: "TIMEOUT" } : result));
      worker.once("error", () => resolve({ output: "", error: "SANDBOX_FAILED" }));
      worker.once("exit", () => resolve({ output: "", error: "SANDBOX_FAILED" }));
    });
  } finally {
    clearTimeout(timer);
    running -= 1;
    worker?.terminate();
  }
};
