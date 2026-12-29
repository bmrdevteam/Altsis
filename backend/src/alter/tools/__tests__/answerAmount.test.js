import { answerValue } from "../lib/responseAnswers.js";

test("답 칸의 한글 금액은 숫자에서 다시 만든다", () => {
  expect(answerValue({ type: "text", label: "금액" }, "468,400원 (사십육만사천사백원정)").value).toBe("468,400원 (사십육만팔천사백원정)");
  expect(answerValue({ type: "textarea", label: "내용" }, " 그대로 ").value).toBe("그대로");
});
