/**
 * 계산 코드 실행. 모델이 짧은 자바스크립트를 쓰면 격리된 곳(services/codeSandbox.js)에서 돌려 출력만 돌려준다.
 *
 * 왜: 모델은 표를 암산했다. 점수 합산·순위·평균, 예산, 조건이 겹치는 시간표, 글자 수처럼 셈으로 정해지는 일은 코드가 해야 맞는다.
 * 셈마다 도구를 하나씩 더하지 않고(count_screen_rows가 그런 도구였다) 셈하는 길 하나를 준다.
 * 저장하지 않고 학교 자료를 새로 읽지도 않는다. 코드가 볼 수 있는 것은 이번 사용자 말(MESSAGE)·첨부 파일(FILES)과 모델이 코드에 적은 값뿐이다.
 */
import { shownAs } from "../../core/sayLine.js";
import { z } from "zod";
import { runSandboxedCode } from "../../../services/codeSandbox.js";
import { looksLikePython } from "../../../services/codeSandboxText.js";
import { chatOnly } from "../lib/chatOnly.js";
import { defineTool } from "../defineTool.js";

const CODE_MAX = 12000;
const WHY = {
  TIMEOUT: "계산이 3초를 넘어 멈췄습니다. 후보를 줄이거나 더 간단한 방법으로 다시 부르세요.",
  BUSY: "지금 계산이 몰려 있습니다. 한 번 더 부르세요.",
  SANDBOX_FAILED: "계산을 돌리지 못했습니다. 코드 없이 셈한 값이면 검산하지 못했다고 말하세요.",
};

// 이름이 code·print일 때 저가 모델은 10번 가운데 10번 파이썬을 적었다(2026-12-26 실무 측정). 그래서 인자 이름이 언어를 말하고, 그래도 오면 언어부터 짚는다.
const PYTHON = "파이썬 코드라 돌리지 못했습니다. 자바스크립트로 다시 쓰세요. 예: const rows = FILES[0].text.split(\"\\n\").map((r) => r.split(\",\")); console.log(rows.length);";

export default defineTool({
  name: "run_code", mcp: "off",
  label: "계산",
  activity: "계산하는 중",
  description:
    "자바스크립트(파이썬 아님)를 격리 실행해 console.log로 찍은 값을 돌려줍니다. 합계·평균·순위·건수·날짜 차이·글자 수·조건에 맞는 배정에 씁니다. 전역 MESSAGE는 이번 사용자 말, FILES는 첨부 파일([{name, text}], 엑셀은 CSV)입니다. 네트워크·학교 자료는 못 봅니다.",
  input: z.object({ javascript: z.string().min(1).max(CODE_MAX).describe("console.log로 끝나는 코드") }).strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "여러 값의 셈(합산·평균·순위·예산)과 조건이 겹치는 배정·시간표는 암산 말고 run_code로 구해 답하세요. 배정은 모든 조건을 코드로 검사해 고른 하나를 다 찍고 그대로 옮기세요. 코드 이야기는 답에 쓰지 마세요.",
  ],
  include: chatOnly,
  async handler(ctx = {}, { javascript: code } = {}) {
    const { output = "", error = "", cut } = await runSandboxedCode({ code, message: String(ctx.userMessage ?? ctx.message ?? ""), files: ctx.files });
    if (error) {
      const why = WHY[error] || (looksLikePython(code) ? PYTHON : "") || `코드 오류: ${error}. 고쳐서 다시 부르세요.`;
      return { summary: why, error: why, ...(output ? { output } : {}), display: shownAs("계산을 다시 하는 중", "read.codeRetry") };
    }
    if (!output.trim()) return { summary: "찍은 값이 없습니다. console.log(값)으로 결과를 찍어 다시 부르세요.", display: shownAs("계산을 다시 하는 중", "read.codeRetry") };
    return { summary: "계산한 값입니다.", output, ...(cut ? { note: "출력이 길어 뒤가 잘렸습니다. 필요한 값만 찍으세요." } : {}), display: shownAs("계산함", "read.codeDone") };
  },
});
