import askUser, { missingNextTool } from "../defs/askUser.tool.js";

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
});
