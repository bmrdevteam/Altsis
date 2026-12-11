import { changeLine, editCheck, isDocEdit, priorDocFromHistory } from "../draftEdit.js";
import { lessonTimingGap } from "../docContracts.js";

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

describe("앞 문서 고치기", () => {
  const prior = priorDocFromHistory(history(plan()));
  const ask = "좋네. 전개 3 토의는 10분으로 줄이고 남는 5분은 정리 시간에 넣어 줘. 출구표 예시 답도 하나 넣어 주고";

  it("대화 기록에서 최근 문서를 읽는다", () => {
    expect(prior.title).toBe("생태계 수업");
    expect(prior.content).toContain("| 전개 3 | 모둠 토의 | 15분 |");
  });

  it("표와 단계 제목이 같은 시간을 두 번 적어도 한 번만 센다", () => {
    expect(lessonTimingGap(plan(), { schoolName: "시험용 햇살중학교" })).toBeNull();
  });

  it("고치기 요청을 알아본다", () => {
    expect(isDocEdit(ask, prior)).toBe(true);
    expect(isDocEdit("다른 문서로 새로 써 줘", prior)).toBe(false);
    expect(isDocEdit("고마워", prior, "생태계 수업")).toBe(true);
  });

  it("요청대로 옮기면 문제 없음", () => {
    const next = plan({ b3: 10, close: 12, extra: "출구표 예시 답: 화단의 거미가 줄면 진딧물이 늘 수 있어요." });
    const { changes, problems } = editCheck({ prior, content: next, request: ask });
    expect(problems).toEqual([]);
    expect(changeLine(changes)).toBe("앞 문서와 달라진 단계 시간: 전개 3 15→10분, 정리 7→12분.");
  });

  it("요청하지 않은 단계 시간이 바뀌거나 남는 시간이 다르면 알린다", () => {
    const next = plan({ b1: 5, b2: 8, b3: 10, close: 17 });
    const { problems } = editCheck({ prior, content: next, request: ask });
    expect(problems.join(" ")).toContain("정리: 요청대로면 12분인데 17분");
    expect(problems.join(" ")).toContain("전개 1: 요청하지 않았는데 8분 → 5분");
  });

  it("요청하지 않은 부분이 빠지거나 글이 크게 줄면 알린다", () => {
    const next = plan({ b3: 10, close: 12 }).replace(/## 평가[\s\S]*$/, "");
    const { problems } = editCheck({ prior, content: next, request: ask });
    expect(problems.join(" ")).toContain("「평가」 부분이 없어졌습니다");
  });

  it("시간을 말하지 않은 고치기에서는 시간이 그대로여야 한다", () => {
    const next = plan({ b2: 12, b3: 13 });
    const { problems } = editCheck({ prior, content: next, request: "출구표 예시 답 하나 넣어 줘" });
    expect(problems.length).toBe(2);
  });
});

describe("고치기가 아닌 말", () => {
  it("문서를 다른 곳에 옮기라는 말은 고치기로 보지 않는다", () => {
    const prior = { title: "안내문", content: "# 안내\n내용" };
    expect(isDocEdit("이거 보드 공지로 넣어 줘", prior)).toBe(false);
    expect(isDocEdit("둘째 문단 말투를 부드럽게 바꿔 줘", prior)).toBe(true);
  });
});

describe("write_document 고치기", () => {
  it("요청하지 않은 곳이 바뀌면 한 번 돌려보내고, 다시 와도 남으면 결과에 사실대로 적는다", async () => {
    const { default: writeDocument } = await import("../../tools/defs/writeDocument.tool.js");
    const prior = priorDocFromHistory(history(plan()));
    const ctx = {
      priorDoc: prior,
      priorDraft: true,
      turnFacts: {},
      userMessage: "전개 3 토의는 10분으로 줄이고 남는 5분은 정리 시간에 넣어 줘",
    };
    const args = { title: "생태계 수업", content: plan({ b1: 5, b2: 8, b3: 10, close: 17 }) };
    const first = await writeDocument.handler(ctx, args);
    expect(first.redo).toBe(true);
    expect(first.summary).toContain("정리: 요청대로면 12분인데 17분");
    const second = await writeDocument.handler(ctx, args);
    expect(second.draft.kind).toBe("document");
    expect(second.summary).toContain("요청과 다르게 남은 곳");
    expect(ctx.turnFacts.docEdit.changes.length).toBe(4);
  });

  it("요청대로 고치면 바로 받고 바뀐 시간을 결과에 적는다", async () => {
    const { default: writeDocument } = await import("../../tools/defs/writeDocument.tool.js");
    const prior = priorDocFromHistory(history(plan()));
    const ctx = { priorDoc: prior, priorDraft: true, turnFacts: {}, userMessage: "전개 3은 10분으로, 남는 5분은 정리로" };
    const done = await writeDocument.handler(ctx, { title: "생태계 수업", content: plan({ b3: 10, close: 12 }) });
    expect(done.redo).toBeUndefined();
    expect(done.summary).toContain("전개 3 15→10분, 정리 7→12분");
  });
});
