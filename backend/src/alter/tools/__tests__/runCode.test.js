/** 계산 도구(run_code)와 격리 실행(services/codeSandbox.js). */
import runCode from "../defs/runCode.tool.js";
import { CODE_OUTPUT_MAX, runSandboxedCode } from "../../../services/codeSandbox.js";

const run = (code, userMessage = "") => runCode.handler({ userMessage }, { javascript: code });

describe("run_code", () => {
  test("사용자 말의 표를 코드로 셈한다", async () => {
    const out = await run('const n = MESSAGE.split("\\n").map(Number); print(n.reduce((a, b) => a + b, 0)); console.log({ avg: 2 });', "1\n2\n3");
    expect(out.output).toBe('6\n{"avg":2}\n');
    expect(out.error).toBeUndefined();
  });
  test("코드 오류와 빈 출력은 고쳐 부르게 돌려준다", async () => {
    expect((await run("없는이름.x")).error).toMatch(/ReferenceError/);
    expect((await run("const a = 1;")).summary).toMatch(/console\.log/);
  });
  test("문자열 안에 그대로 들어온 줄바꿈은 고쳐서 돌린다", async () => {
    expect((await run('// it\'s\nconst rows = MESSAGE.split("\n");\nconsole.log(rows.length);', "a\nb")).output).toBe("2\n");
  });
  test("파이썬이면 언어를 짚고, 문법 오류는 줄을 알려 준다", async () => {
    expect((await run("rows = MESSAGE.split()\nfor r in rows:\n    print(r)")).error).toMatch(/파이썬/);
    expect((await run("const a = 1;\nconst b = a +* 2;")).error).toMatch(/2째 줄: const b/);
  });
  test("찍지 않고 값만 적으면 그 값을 낸다", async () => {
    expect((await run("[1, 2].map((n) => n * 2)")).output).toBe("[2,4]");
  });
});

describe("격리", () => {
  test("Node와 바깥 세상에 닿지 못한다", async () => {
    const { output } = await runSandboxedCode({
      code: 'print(typeof process, typeof require, typeof fetch, typeof WebAssembly); print([].constructor.constructor("return typeof process")());',
    });
    expect(output).toBe("undefined undefined undefined undefined\nundefined\n");
  });
  test("끝나지 않는 코드는 멈춘다", async () => {
    expect((await runSandboxedCode({ code: "while (true) {}", deadlineMs: 200 })).error).toBe("TIMEOUT");
  });
  test("메모리와 출력에 상한이 있다", async () => {
    expect((await runSandboxedCode({ code: "const a = []; while (true) a.push('x'.repeat(1e6) + a.length);" })).error).toBeTruthy();
    const long = await runSandboxedCode({ code: `print("x".repeat(${CODE_OUTPUT_MAX * 2}))` });
    expect(long.output.length).toBe(CODE_OUTPUT_MAX);
    expect(long.cut).toBe(true);
  }, 20000);
});
