import { priorDocFromHistory } from "../../core/draftEdit.js";

const plan = ({ intro = 5, b1 = 8, b2 = 10, b3 = 15, close = 7, extra = "" } = {}) =>
  [
    "# 학교 주변 생태계 탐구",
    "| 단계 | 활동 | 시간 |",
    "|---|---|---|",
    `| 도입 | 지난 시간 화단 관찰 떠올리기 | ${intro}분 |`,
    `| 전개 1 | 관찰 기록 정리 | ${b1}분 |`,
    `| 전개 2 | 먹이 관계 그리기 | ${b2}분 |`,
    `| 전개 3 | 모둠 토의 | ${b3}분 |`,
    `| 정리 | 출구표 | ${close}분 |`,
    `## 도입 (${intro}분)`,
    "화단에서 찾은 12종, 운동장 8종을 떠올립니다.",
    `## 전개 1: 관찰 기록 정리 (${b1}분)`,
    `## 전개 2: 먹이 관계 그리기 (${b2}분)`,
    `## 전개 3: 모둠 토의 (${b3}분)`,
    `## 정리 (${close}분)`,
    extra,
    "## 평가",
    "관찰 기록을 근거로 먹이 관계를 설명하는가.",
  ].join("\n");

const history = (content) => [
  { role: "user", content: "수업 계획안 써 줘" },
  { role: "assistant", content: `썼어요.\n\n[작성한 문서「생태계 수업」. 사용자 화면의 카드에 있는 버튼: 크게 보기]\n${content}` },
];

describe("write_document 고치기", () => {
  it("요청하지 않은 곳이 바뀌어도 문서는 내고, 무엇이 다른지와 되살리는 법을 한 번 알린다", async () => {
    const { default: writeDocument } = await import("../defs/writeDocument.tool.js");
    const prior = priorDocFromHistory(history(plan()));
    const ctx = {
      priorDoc: prior,
      priorDraft: true,
      turnFacts: {},
      userMessage: "전개 3 토의는 10분으로 줄이고 남는 5분은 정리 시간에 넣어 줘",
    };
    const args = { title: "생태계 수업", content: plan({ b1: 5, b2: 8, b3: 10, close: 17 }) };
    const first = await writeDocument.handler(ctx, args);
    expect(first.error).toBeUndefined();
    expect(first.draft.kind).toBe("document");
    expect(first.summary).toContain("정리: 요청대로면 12분인데 17분");
    expect(first.guide).toContain("한 번 더 부르세요");
    expect(first.summary).not.toContain("한 번 더 부르세요"); // 할 일은 데이터 칸 밖(agent/toolGuide.js)
    const second = await writeDocument.handler(ctx, args);
    expect(second.draft.kind).toBe("document");
    expect(second.summary).toContain("앞 문서와 다른 곳");
    expect(second.guide).toBeUndefined(); // 제 오타를 고쳐 다시 내라는 말도 한 턴에 한 번
    expect(first.guide).toContain("오타나 틀린 값");
    expect(ctx.turnFacts.docEdit.changes.length).toBe(4);
  });

  it("요청대로 고치면 바로 받고 바뀐 시간을 결과에 적는다", async () => {
    const { default: writeDocument } = await import("../defs/writeDocument.tool.js");
    const prior = priorDocFromHistory(history(plan()));
    const ctx = { priorDoc: prior, priorDraft: true, turnFacts: {}, userMessage: "전개 3은 10분으로, 남는 5분은 정리로" };
    const done = await writeDocument.handler(ctx, { title: "생태계 수업", content: plan({ b3: 10, close: 12 }) });
    expect(done.redo).toBeUndefined();
    expect(done.summary).toContain("전개 3 15→10분, 정리 7→12분");
    expect(done.draft.writeMode).toBe("refine");
  });
});

it("본문 끝 줄에 홀로 남은 따옴표를 뺀다(2026-12-26 teacher 측정)", async () => {
  const { default: writeDocument } = await import("../defs/writeDocument.tool.js");
  const out = await writeDocument.handler({ turnFacts: {}, userMessage: "분석 써 줘" }, { title: "성적 분석", content: "- 보충 방안을 협의합니다.\n\"" });
  expect(out.draft.content).toBe("- 보충 방안을 협의합니다.");
});

it("앞 문서에 붙여 달라는데 넣을 것만 새 글로 써 오면 한 번 돌려보내고, 다시 부르면 받는다(#2917)", async () => {
  const { default: writeDocument } = await import("../defs/writeDocument.tool.js");
  const ctx = { priorDoc: priorDocFromHistory(history(plan())), priorDraft: true, turnFacts: {}, userMessage: "3문항 확인 퀴즈와 정답·해설을 문서에 바로 붙여 줘." };
  const quiz = { title: "확인 퀴즈", content: "# 확인 퀴즈\n1. 광합성에 필요한 기체는? ① 산소 ② 이산화탄소\n정답 ②, 잎의 기공으로 들어온다." };
  const first = await writeDocument.handler(ctx, quiz);
  expect(first.redo).toBe(true);
  expect(first.error).toContain("생태계 수업");
  expect((await writeDocument.handler(ctx, quiz)).draft.title).toBe("확인 퀴즈");
  const whole = await writeDocument.handler({ ...ctx, turnFacts: {} }, { title: "생태계 수업", content: `${plan()}\n## 확인 퀴즈\n1. 광합성에 필요한 기체는?` });
  expect(whole.draft.writeMode).toBe("refine");
});

it("계획서를 결과 보고서로 새로 쓰면 앞 문서 이름을 그대로 달고 와도 결과 보고로 바꾼다(teacher21 tc-draft-result)", async () => {
  const { default: writeDocument } = await import("../defs/writeDocument.tool.js");
  const title = "2026학년도 독서 토론 캠프 운영 계획";
  const ctx = (userMessage) => ({ priorDoc: { title, content: "1. 목적: 독서 토론 역량을 기름\n2. 대상: 32명" }, priorDraft: true, turnFacts: {}, userMessage });
  const args = { title, content: "## 1. 목적 및 개요\n- 실제 참가 29명\n\n## 2. 결과\n- 만족도 좋음" };
  expect((await writeDocument.handler(ctx("행사 끝났어. 결과 보고서로 써 줘."), args)).draft.title).toBe("2026학년도 독서 토론 캠프 결과 보고");
  const kept = { title, content: `${ctx("").priorDoc.content}\n3. 결과 보고: 1월 15일` };
  expect((await writeDocument.handler(ctx("결과 보고 일정도 넣어 줘."), kept)).draft.title).toBe(title);
});
