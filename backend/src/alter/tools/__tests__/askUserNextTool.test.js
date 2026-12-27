import askUser, { fitQuestion, missingNextTool } from "../defs/askUser.tool.js";

/**
 * #1197: 할 수 없는 일(백업 복원)의 날짜를 카드로 먼저 물어 되는 일처럼 보였다.
 * 되묻기는 답을 받아 부를 도구가 이번 턴에 있을 때만 카드를 만든다.
 */
const turn = (...names) => ({ userMessage: "지난주 백업으로 복원해 줘", turnFacts: { hasTool: (name) => names.includes(name) } });
const args = (nextTool) => ({
  question: "어느 백업으로 복원할까요?",
  options: [{ label: "12월 10일 백업" }, { label: "12월 11일 백업" }],
  ...(nextTool === undefined ? {} : { nextTool }),
});

describe("ask_user nextTool(#1197)", () => {
  test("답을 받을 도구가 이번 턴에 없으면 카드를 만들지 않고 할 수 없다고 먼저 말하게 한다", async () => {
    const out = await askUser.handler(turn("ask_user", "find_settings"), args("restore_backup"));
    expect(out.ask).toBeUndefined();
    expect(out.error).toContain("「restore_backup」 도구가 이번 턴에 없어");
    expect(out.error).toContain("할 수 없다고 먼저 말한 뒤");
    expect(out.error).not.toContain("open_work");
  });

  test("닫힌 업무 갈래가 있으면 먼저 열라고 알린다", () => {
    expect(missingNextTool(turn("open_work"), "manage_course")).toContain("open_work");
  });

  test("도구가 있거나 글 답에만 쓰는 질문이면 카드를 만든다", async () => {
    expect((await askUser.handler(turn("manage_course"), args("manage_course"))).ask).toBeTruthy();
    expect((await askUser.handler(turn(), args("answer"))).ask).toBeTruthy();
    expect((await askUser.handler(turn(), args())).ask).toBeTruthy();
  });

  test("턴 도구 목록을 모르는 실행(평가 대역)에서는 막지 않는다", async () => {
    expect((await askUser.handler({ userMessage: "x" }, args("restore_backup"))).ask).toBeTruthy();
  });
});

describe("ask_user 보기 하나", () => {
  test("찾은 대상(ref) 하나뿐이면 카드를 만들지 않고 그것으로 이어 하게 한다(2026-12-16 기준선 3회차)", async () => {
    const out = await askUser.handler(turn("ask_user"), {
      question: "어느 보드에 만들까요?",
      options: [{ label: "Altsis 개발팀", ref: "b1" }],
    });
    expect(out.ask).toBeUndefined();
    expect(out.error).toContain("「Altsis 개발팀」 하나뿐이라 묻지 않았습니다");
  });

  test("ref 없는 보기 하나는 적어 받는 질문이라 적는 칸을 열어 묻는다(newtools r14 lib-create-bare)", async () => {
    const out = await askUser.handler(turn("ask_user"), {
      question: "추가할 지침의 제목과 내용을 알려 주세요.",
      options: [{ label: "지침 작성하기" }],
      allowText: false,
    });
    expect(out.ask?.options).toHaveLength(1);
    expect(out.ask?.allowText).toBe(true);
  });

  test("allowText: true면 적어 받는 질문이라 보기 하나여도 묻는다(newtools 8회차)", async () => {
    const out = await askUser.handler(turn("ask_user"), { question: "지침 제목과 내용을 적어 주세요.", options: [{ label: "입력하기" }], allowText: true });
    expect(out.ask?.question).toBe("지침 제목과 내용을 적어 주세요.");
    expect(out.ask?.allowText).toBe(true);
  });
});


describe("ask_user 한도를 넘은 글(#2754)", () => {
  test("물음이 길면 자르지 않고 줄여 다시 쓰게 한다", async () => {
    const out = await askUser.handler(turn("ask_user"), { question: "The grading tool shows no students left to grade, ".repeat(5), options: [{ label: "A" }, { label: "B" }] });
    expect(out.ask).toBeUndefined();
    expect(out.error).toContain("question 200자");
  });
  test("보기 설명이 길어도 카드를 만들지 않는다", async () => {
    const out = await askUser.handler(turn("ask_user"), { question: "Which one?", options: [{ label: "A", description: "x".repeat(130) }, { label: "B" }] });
    expect(out.error).toContain("description 120자");
  });

  const LONG = { question: `${"The grading tool shows no students left to grade, but two answers came in after the deadline. ".repeat(3)}Should I grade the late answers too?`, options: [{ label: "Grade them", description: `${"Late answers are graded with the same rubric as the others. ".repeat(3)}Additional notes follow.` }, { label: "Skip" }] };

  test("같은 턴에 또 넘치면 돌려보내지 않고 낱말 사이에서 끊어 보인다 — 물음 문장은 지킨다", async () => {
    const ctx = turn("ask_user");
    expect((await askUser.handler(ctx, LONG)).error).toContain("question 200자");
    const out = await askUser.handler(ctx, LONG);
    expect(out.error).toBeUndefined();
    expect(out.ask.question.length).toBeLessThanOrEqual(200);
    expect(out.ask.question.endsWith("… Should I grade the late answers too?")).toBe(true); // 실제 물음이 남는다
    expect(out.ask.question.startsWith("The grading tool shows no students left to grade")).toBe(true);
    const desc = out.ask.options[0].description;
    expect(desc.length).toBeLessThanOrEqual(120);
    expect(desc.endsWith("…")).toBe(true);
    expect(desc).toBe("Late answers are graded with the same rubric as the others. Late answers are graded with the same rubric as the others…"); // 낱말 가운데서 끊지 않는다(「…allowed. Ad」)
  });

  test("턴 기억이 없는 실행은 돌려보낼 수 없으니 바로 끊어 보인다", async () => {
    const out = await askUser.handler({ userMessage: "채점해 줘" }, LONG);
    expect(out.ask.question.endsWith("Should I grade the late answers too?")).toBe(true);
  });

  test("fitQuestion: 한도 안이면 그대로, 물음 문장이 없으면 낱말 사이에서 끊고, 물음만으로 넘치면 물음을 끊는다", () => {
    expect(fitQuestion("어느 보드에 올릴까요?")).toBe("어느 보드에 올릴까요?");
    expect(fitQuestion("가나다 ".repeat(100), 30)).toBe("가나다 가나다 가나다 가나다 가나다 가나다 가나다…");
    expect(fitQuestion(`${"word ".repeat(60)}?`, 40).endsWith("…")).toBe(true);
    expect(fitQuestion(`${"상황 설명입니다. ".repeat(30)}어느 것으로 할까요? 덧붙임.`, 60)).toBe("상황 설명입니다. 상황 설명입니다. 상황 설명입니다. 상황 설명입니다. 상황… 어느 것으로 할까요?");
  });
});

test("보기에 도구에 넣는 목록 꼴이 와도 값만 보인다(#2754)", async () => {
  const options = [{ label: "국어, 월 3교시", description: 'Subject 국어, periods ["월 3교시", "화 2교시"]' }, { label: "[안내] 다른 시간", description: "직접 말하기 [선택]" }];
  const out = await askUser.handler(turn(), { question: "언제 열까요?", options });
  expect(out.ask.options[0].description).toBe("Subject 국어, periods 월 3교시, 화 2교시");
  expect(out.ask.options[1]).toEqual(expect.objectContaining({ label: "[안내] 다른 시간", description: "직접 말하기 [선택]" }));
});
