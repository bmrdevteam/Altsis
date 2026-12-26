import { tellUnseen } from "../finalChecks.js";

const LONG = "제1조 이 규정은 학생 자치회의 일을 정합니다. ".repeat(12);

describe("도구를 부르며 함께 쓴 글", () => {
  test("답만큼 긴 글이면 사용자가 보지 못했다고 마지막 도구 결과에 알린다", () => {
    const messages = [{ role: "assistant", content: LONG }, { role: "tool", content: "할 일 없음" }];
    tellUnseen(messages, LONG);
    expect(messages[1].content).toContain("할 일 없음");
    expect(messages[1].content).toContain("사용자에게 보이지 않았습니다");
    expect(messages).toHaveLength(2);
  });
  test("짧아도 했다고 말했으면 정정하지 말라고 알린다(#2967)", () => {
    const messages = [{ role: "tool", content: "확인 카드를 만들지 않았고 아무것도 바뀌지 않았습니다." }];
    tellUnseen(messages, "확인 카드를 다시 만들었습니다.");
    expect(messages[0].content).toContain("정정합니다");
  });
  test("짧은 말이나 도구 결과가 없으면 그대로 둔다", () => {
    const messages = [{ role: "tool", content: "결과" }];
    tellUnseen(messages, "할 일을 보겠습니다.");
    expect(messages[0].content).toBe("결과");
    const plain = [{ role: "user", content: "말" }];
    tellUnseen(plain, LONG);
    expect(plain[0].content).toBe("말");
  });
});
