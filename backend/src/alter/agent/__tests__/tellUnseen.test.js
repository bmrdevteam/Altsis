import { createFinalChecks, tellUnseen } from "../finalChecks.js";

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

describe("돌려보낸 도구와 함께 쓴 표", () => {
  const TABLE = "학생별 점수입니다.\n\n| 학생 | 1번 | 2번 | 서술형 | 총점 |\n|---|---|---|---|---|\n| 가람 | 10 | 10 | 47.5 | 67.5 |\n| 나리 | 10 | 0 | 38.75 | 48.75 |\n| 다온 | 0 | 10 | 20.25 | 30.25 |\n\n총점은 문항 점수를 모두 더한 값입니다.";
  const POINTER = "학생 셋의 점수 표는 위에 있습니다. 아직 저장하지 않았습니다.";
  const turn = { called: new Set(["grade_responses"]) };
  const after = (...calls) => {
    const checks = createFinalChecks();
    for (const failed of calls) checks.unseen([{ role: "tool", content: "결과" }], TABLE, [{ name: "grade_responses", failed }], turn);
    return checks;
  };
  test("도구가 모두 돌려보내졌는데 답이 표를 잃었으면 먼저 쓴 글을 답으로 쓴다(tc-grade-after-doc)", () => {
    expect(after(true).settle(POINTER, turn)).toBe(TABLE);
    expect(after(true, true).settle(POINTER, turn)).toBe(TABLE);
  });
  test("표를 다시 쓴 답, 카드가 나온 턴, 도구가 새로 읽어 온 턴은 그대로 둔다", () => {
    const again = TABLE.replace("입니다.", "이에요.");
    expect(after(true).settle(again, turn)).toBe(again);
    expect(after(true).settle(POINTER, { ...turn, draft: {} })).toBe(POINTER);
    expect(after(false).settle(POINTER, turn)).toBe(POINTER);
    expect(after(true, false).settle(POINTER, turn)).toBe(POINTER);
  });
});

test("점검이 되돌린 뒤 도구가 일을 마치면 먼저 쓴 답을 사용자가 못 봤다고 한 번 알린다(ch-07a·13a)", () => {
  const checks = createFinalChecks([{ id: "read", check: () => ({ tag: "_read", payload: { note: "문서를 고치세요" } }) }]);
  const turn = { called: new Set() };
  const run = (failed) => {
    const messages = [{ role: "tool", content: "결과" }];
    checks.unseen(messages, "", [{ name: "edit_document", failed }], turn);
    return messages[0].content;
  };
  expect(run(false)).toBe("결과");
  checks.next("고쳤습니다.", turn);
  expect(run(true)).toBe("결과");
  expect(run(false)).toContain("점검 전에 쓴 답은 사용자에게 보이지 않았습니다");
  expect(run(false)).toBe("결과");
});
