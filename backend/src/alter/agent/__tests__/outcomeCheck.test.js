import { jest } from "@jest/globals";
import { OUTCOME_STEP, checkAgainstOutcome, outcomeCheckTurn, withMadeDocs, withoutPhantomFix } from "../outcomeCheck.js";
import { turnOutcome } from "../../core/turnOutcome.js";

const writeTools = new Set(["write_post", "create_calendar_event"]);

describe("턴 결과 상태(계획 2단계)", () => {
  test("서버가 아는 사실로 상태 하나를 정한다", () => {
    expect(turnOutcome({ steps: [{ name: "write_post", status: "done" }], confirmation: { title: "글쓰기" }, writeTools })).toEqual({
      state: "pending",
      writes: ["write_post"],
      card: "글쓰기",
    });
    expect(turnOutcome({ steps: [], ask: { id: "a" }, writeTools }).state).toBe("asked");
    expect(turnOutcome({ draft: { kind: "document" }, writeTools }).state).toBe("drafted");
    expect(turnOutcome({ steps: [{ name: "write_post", status: "error" }], writeTools })).toEqual({ state: "unsaved", writes: ["write_post"] });
    expect(turnOutcome({ steps: [{ name: "search_school_data", status: "done" }], writeTools })).toEqual({ state: "read", writes: [] });
  });
});

describe("답을 상태와 대조하기", () => {
  const pending = { state: "pending", writes: ["write_post"], card: "글쓰기" };

  test("상태 설명과 답을 검토 모델에 보낸다", () => {
    const turn = outcomeCheckTurn(pending, "글을 올렸습니다.");
    expect(turn.messages[0].content).toContain("아직 누르지 않았다");
    expect(turn.messages[0].content).toContain("카드: 글쓰기");
    expect(turn.messages[0].content).toContain("글을 올렸습니다.");
  });

  test("카드와 함께 문서를 쓴 턴은 그 문서도 사실로 알린다(tc-doc-keep-values: 고친 문서를 「아직 고치지 않았습니다」로 뒤집음)", () => {
    const outcome = turnOutcome({ confirmation: { title: "일정 추가" }, draft: { kind: "document", title: "현장학습 계획안" }, writeTools });
    expect(outcome).toMatchObject({ state: "pending", document: "현장학습 계획안" });
    expect(outcomeCheckTurn(outcome, "계획안을 고쳤습니다.").messages[0].content).toContain("이번 턴에 다 쓴 문서(이미 사용자에게 보임): 「현장학습 계획안」");
    expect(turnOutcome({ confirmation: { title: "활동 만들기" }, draft: { kind: "activity", title: "퀴즈" }, writeTools }).document).toBeUndefined();
  });

  test("카드와 함께 보이는 발표·시트·홈페이지도 만들었다는 말이 사실이라고 알린다", () => {
    for (const [kind, name] of [["deck", "발표"], ["sheet", "시트"], ["site", "홈페이지"]]) {
      const outcome = turnOutcome({ confirmation: { title: name }, draft: { kind, title: "광합성" }, writeTools });
      expect(outcomeCheckTurn(outcome, "만들었습니다.").messages[0].content).toContain(`이번 턴에 다 쓴 ${name}(이미 사용자에게 보임): 「광합성」`);
    }
  });

  test("서버가 지은 답은 모델에 대조를 맡기지 않는다(2026-12-27: 「홈페이지를 만들었습니다」를 「확인 카드를 만들었습니다」로 뒤집음)", async () => {
    const reviewGenerate = jest.fn(async () => ({ text: "홈페이지를 만드는 확인 카드를 만들었습니다. 넣을 보드를 골라 주세요." }));
    const text = "「광합성」 홈페이지를 만들었습니다. 넣을 보드를 골라 주세요.";
    const turn = { text, steps: [], confirmation: { title: "홈페이지" }, draft: { kind: "site", title: "광합성" } };
    const out = await OUTCOME_STEP.run({ result: { ...turn, made: true } }, { mode: "chat", writeTools, reviewGenerate });
    expect(out.result.text).toBe(text);
    expect(out.result.outcome.state).toBe("pending");
    expect(reviewGenerate).not.toHaveBeenCalled();
    await OUTCOME_STEP.run({ result: turn }, { mode: "chat", writeTools, reviewGenerate });
    expect(reviewGenerate).toHaveBeenCalledTimes(1);
  });

  test("확인 카드 없이 발표·시트만 만든 턴은 모델이 쓴 답도 그대로 둔다(2026-12-27: 없는 저장 카드를 누르라고 바뀜)", async () => {
    const reviewGenerate = jest.fn(async () => ({ text: "카드를 누르면 시트가 저장됩니다." }));
    const text = "「물의 순환」 발표와 관찰 기록 시트를 만들었습니다. 넣을 보드를 골라 주세요.";
    const result = { text, steps: [], confirmation: null, draft: { kind: "sheet", title: "관찰 기록" } };
    const out = await OUTCOME_STEP.run({ result }, { mode: "chat", writeTools, reviewGenerate });
    expect(out.result.text).toBe(text);
    expect(out.result.outcome.state).toBe("drafted");
    expect(reviewGenerate).not.toHaveBeenCalled();
  });

  test("어긋난 답은 고친 답으로 바꾸고, OK면 그대로 둔다", async () => {
    const fixed = await checkAgainstOutcome({ text: "글을 올렸습니다.", outcome: pending, generate: async () => ({ text: "카드를 누르면 글이 올라갑니다." }) });
    expect(fixed).toEqual({ text: "카드를 누르면 글이 올라갑니다.", changed: true });
    const same = await checkAgainstOutcome({ text: "카드를 누르면 올라갑니다.", outcome: pending, generate: async () => ({ text: "OK" }) });
    expect(same.changed).toBe(false);
  });

  test("답을 크게 바꾸거나 비운 결과·모델 오류는 받지 않는다", async () => {
    const text = "「[측정] 공지」 글을 비공개로 쓰는 카드를 준비했습니다. 본문은 요청 그대로입니다.";
    expect((await checkAgainstOutcome({ text, outcome: pending, generate: async () => ({ text: "네" }) })).changed).toBe(false);
    expect((await checkAgainstOutcome({ text, outcome: pending, generate: async () => ({ text: `${text}\n${text}\n${text}` }) })).changed).toBe(false);
    expect((await checkAgainstOutcome({ text, outcome: pending, generate: async () => { throw new Error("x"); } })).changed).toBe(false);
  });

  test("읽기만 한 턴과 초안 턴은 모델을 부르지 않는다", async () => {
    let calls = 0;
    const generate = async () => { calls += 1; return { text: "바뀜" }; };
    await checkAgainstOutcome({ text: "목록입니다.", outcome: { state: "read" }, generate });
    await checkAgainstOutcome({ text: "초안입니다.", outcome: { state: "drafted" }, generate });
    expect(calls).toBe(0);
  });

  test("읽기만 한 턴에 되돌린 뒤에도 이번 턴에 바꿨다고 하면 기록에 맞게 고친다(#1767 49R)", async () => {
    const text = "「[피클 시험] 49R 보드B/[피클 시험] 49R 투표B」 활동의 공개 여부를 공개로 바꿨습니다.";
    let seen = "";
    const generate = async (turn) => {
      seen = turn.messages[0].content;
      return { text: "「[피클 시험] 49R 보드B/[피클 시험] 49R 투표B」 활동의 공개 여부는 아직 바꾸지 않았습니다." };
    };
    const out = await checkAgainstOutcome({ text, outcome: { state: "read" }, generate });
    expect(out.changed).toBe(true);
    expect(seen).toContain("저장·게시·변경·삭제·전송된 것은 하나도 없고");
  });

  test("후처리 단계는 상태를 결과에 싣고 카드 결과 줄을 뺀다", async () => {
    const state = { result: { text: "넣을게요. [확인 카드: 사용자가 눌러 반영함]", steps: [{ name: "create_calendar_event", status: "done" }], confirmation: { title: "일정" } } };
    const out = await OUTCOME_STEP.run(state, { mode: "chat", writeTools, reviewGenerate: async () => ({ text: "OK" }) });
    expect(out.result.outcome.state).toBe("pending");
    expect(out.result.text).toBe("넣을게요.");
  });
  test("카드 내용과 다른 값을 말하는 답도 대조한다: 검사기에 카드 요약이 간다(#1757 50R)", async () => {
    const outcome = turnOutcome({
      steps: [{ name: "write_post", status: "done" }],
      confirmation: { title: "보드 글쓰기 진행", summary: "「개발팀」 보드에 「글D」를 비공개 초안으로 올립니다." },
      writeTools,
    });
    expect(outcome.card).toBe("보드 글쓰기 진행 — 「개발팀」 보드에 「글D」를 비공개 초안으로 올립니다.");
    let seen = "";
    const generate = async (turn) => {
      seen = `${turn.systemInstruction}\n${turn.messages[0].content}`;
      return { text: "「글D」를 비공개 초안으로 올리는 확인 카드를 만들었습니다. 카드를 누르면 저장됩니다." };
    };
    const out = await checkAgainstOutcome({ text: "「글D」를 공개로 올리도록 초안을 작성했습니다. 카드를 누르면 저장됩니다.", outcome, generate });
    expect(out.changed).toBe(true);
    expect(seen).toContain("비공개 초안으로 올립니다");
  });
});

test("카드 뒤에 이어 할 일을 대조하는 모델에 준다(빠졌다고 답하지 않게)", async () => {
  const plan = { steps: [{ status: "pending", quote: "전날 알림도 걸어 줘" }, { status: "skipped", quote: "지워" }] };
  let sent = "";
  const generate = async ({ messages }) => ((sent = messages[0].content), { text: "OK" });
  await OUTCOME_STEP.run({ result: { text: "일정 카드를 만들었습니다.", steps: [], confirmation: { title: "일정" } } }, { mode: "chat", reviewGenerate: generate, writeTurn: { plan } });
  expect(sent).toContain("카드 뒤에 이어 할 일: 전날 알림도 걸어 줘\n");
});

describe("문서를 다시 쓰지 않은 턴(#2979)", () => {
  test("고쳤다는 답이 남으면 문서가 그대로라는 사실을 주고 고친다", async () => {
    const seen = [];
    const generate = async (turn) => { seen.push(turn.messages[0].content); return { text: "표를 아직 문서에 넣지 못했습니다." }; };
    const args = { text: "표를 문서 끝에 추가해 다시 작성했습니다.", outcome: { state: "read", writes: [] }, generate, request: "예상 답안을 문서 끝에 표로 붙여 줘", priorDoc: { title: "수업안", content: "## 목표\n논증" } };
    expect((await checkAgainstOutcome(args)).text).toBe("표를 아직 문서에 넣지 못했습니다.");
    expect(seen[0]).toContain("「수업안」은 앞 턴 그대로");
    expect((await checkAgainstOutcome({ ...args, priorDoc: null })).changed).toBe(false);
  });
});

test("되묻고 끝난 턴에 만든 문서를 답이 말하지 않으면 앞에 알린다", () => {
  const draft = { kind: "document", title: "안내문", earlier: [{ title: "계획서" }] };
  expect(withMadeDocs("어느 보드에 만들까요?", { outcome: { state: "asked" }, draft })).toContain("문서 2개를 만들었어요: 「계획서」, 「안내문」.");
  expect(withMadeDocs("「계획서」를 만들었어요.", { outcome: { state: "asked" }, draft })).toBe("「계획서」를 만들었어요.");
  expect(withMadeDocs("답", { outcome: { state: "drafted" }, draft })).toBe("답");
});

test("첫 답에서는 한 적 없는 말의 정정만 빼고 나머지는 둔다", () => {
  const text = "**가온**\n창문을 염.\n\n정정할 점이 있습니다. 앞서 확인 카드가 뜬다고 말씀드렸지만, 저장한 것은 없습니다. 「종합의견」에 넣으려면 말씀해 주세요.";
  expect(withoutPhantomFix(text, true)).toBe("**가온**\n창문을 염.\n\n「종합의견」에 넣으려면 말씀해 주세요.");
  expect(withoutPhantomFix(text, false)).toBe(text);
  expect(withoutPhantomFix("정정할 점이 있습니다.", true)).toBe("정정할 점이 있습니다.");
});

test("앞에서 메모를 여러 줄로 준 대화에서도 문서에 덧붙인 일을 알린다. 첨부 파일이 있으면 말하지 않는다(ch-10d)", async () => {
  const history = [{ role: "user", content: "자율학습 안내문 써 줘\n날짜 4월 8일\n장소 도서관\n21시 정문 동행" }, { role: "assistant", content: "안내문을 만들었습니다." }];
  const draft = { kind: "document", title: "감독 교사 안내", content: "# 감독 교사 안내\n- 장소: 도서관\n- 교대 요청은 배정일 전날까지 교무실에 알립니다." };
  const text = "감독 교사 안내를 문서로 만들었습니다. 장소와 귀가 동행은 안내문에 있던 대로 적었고, 문서 카드에서 내려받을 수 있습니다.";
  const reviewGenerate = async ({ messages }) => ({ text: messages[0].content.includes("[후보]") ? "1=2" : "OK" });
  const run = async (input) => (await OUTCOME_STEP.run({ result: { text, draft } }, { mode: "chat", writeTools: new Set(), reviewGenerate, input: { message: "감독 교사용으로도 써 줘.", history, ...input } })).result.text;
  expect(await run({})).toContain("제가 정해 넣은 내용입니다: 「교대 요청은 배정일 전날까지 교무실에 알립니다.」");
  expect(await run({ files: [{ text: "교대 규정" }] })).not.toContain("정해 넣은");
});

test("묽히는 글인지는 앞 대화까지 보고, 거꾸로 적은 산의 순서를 바로잡는다(ch-19c)", async () => {
  const history = [{ role: "user", content: "실험 안내로 정리해 줘." }, { role: "assistant", content: "묽은 황산 만들기 순서입니다." }];
  const text = "비커에 물을 먼저 담습니다. 물에 진한 황산을 붓지 않습니다.";
  const { result } = await OUTCOME_STEP.run({ result: { text, steps: [] } }, { mode: "chat", writeTools: new Set(), reviewGenerate: async () => ({ text: "OK" }), input: { message: "순서 바로잡아 줘.", history } });
  expect(result.text).toBe("비커에 물을 먼저 담습니다. 진한 황산에 물을 붓지 않습니다.");
});

test("되묻는 턴도 이번에 다 쓴 문서를 함께 알린다(2026-12-29 ch-14d: 만든 수업안을 「아직 만들지 않았습니다」로 뒤집음)", () => {
  const made = turnOutcome({ ask: { question: "다음은?" }, draft: { kind: "document", title: "버블 정렬 수업안" } });
  expect(made).toMatchObject({ state: "asked", document: "버블 정렬 수업안", made: "문서" });
  expect(turnOutcome({ ask: { question: "언제?" } })).not.toHaveProperty("document");
});
