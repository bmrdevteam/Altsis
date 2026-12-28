/** 답이 실제 결과물과 다르게 말하던 까닭들(2026-12-28 chain2). 같은 꼴의 다른 내용으로 확인한다. */
import { jest } from "@jest/globals";
import { matchDocAnswer } from "../docAnswerCheck.js";
import { checkAgainstOutcome } from "../outcomeCheck.js";
import { withEarlier } from "../../core/draftBundle.js";
import { withoutInnerTalk } from "../../core/innerTalk.js";
import { leftoverCounts, lostFromKept } from "../../core/keptParts.js";
import { sheetChanges } from "../../core/sheetChanges.js";
import { turnOutcome } from "../../core/turnOutcome.js";
import { askedToKeep, saidKept } from "../../routing/rules/keepAsk.js";
import { sourceDraftDone, sourceDraftTurn } from "../../skills/sourceDrafts.js";
import editDocument from "../../tools/defs/editDocument.tool.js";
import writeDocument from "../../tools/defs/writeDocument.tool.js";

const doc = (title, content) => ({ kind: "document", title, content });

describe("되묻고 끝난 턴에도 다 쓴 문서가 있으면 검사기에 알린다(ch-20d)", () => {
  test("문서의 이름을 상태에 싣고, 문서가 없으면 싣지 않는다", async () => {
    const outcome = turnOutcome({ ask: { question: "더 할까요?" }, draft: doc("보충 문제지", "# 보충 문제지") });
    expect(outcome).toMatchObject({ state: "asked", document: "보충 문제지", made: "문서" });
    expect(turnOutcome({ ask: { question: "어느 반인가요?" } }).document).toBeUndefined();
    const generate = jest.fn(async () => ({ text: "OK" }));
    await checkAgainstOutcome({ text: "보충 문제지를 만들었습니다.", outcome, generate });
    expect(generate.mock.calls[0][0].messages[0].content).toContain("「보충 문제지」. 이것을 만들거나 고쳤다는 말은 사실이다");
  });
});

describe("그대로 두라는 줄(ch-14b)", () => {
  const prior = "# 연 만들기\n\n- 준비물: 한지, 대나무 살(2개), 풀, 실, 얼레\n- 장소: 과학실\n\n만들고 날립니다.";
  const short = "# 연 만들기\n\n- 준비물: 한지, 대나무 살, 풀\n\n만들고 날립니다.";
  test("그대로 두라고 한 이름만 찾는다", () => {
    expect(askedToKeep("한 장으로 줄여 줘. 준비물이랑 시간은 빼지 말고.")).toEqual(["준비물이랑 시간은"]);
    expect(askedToKeep("준비물은 표로 바꾸고 장소는 그대로 둬.")).toEqual(["장소는"]);
    expect(askedToKeep("준비물만 고쳐 줘. 나머지는 그대로.")).toEqual([]);
    expect(saidKept("준비물은 그대로 두었고, 평가는 뺐습니다.")).toEqual(["준비물은"]);
  });
  test("늘어놓은 것이 문서 어디에도 없을 때만 빠졌다고 본다", () => {
    const parts = ["준비물은"];
    expect(lostFromKept({ parts, prior, content: short })).toEqual(["「준비물」에서 빠진 것: 실, 얼레"]);
    expect(lostFromKept({ parts, prior, content: `${short}\n| 5분 | 얼레에 실 감기 |` })).toEqual([]);
    expect(lostFromKept({ parts: ["장소는"], prior, content: short })).toEqual([]);
    expect(lostFromKept({ parts: ["준비물에는 풀을"], prior, content: short })).toEqual([]);
  });
  test("문서는 한 번 돌려보내고, 두 번째에는 낸다", async () => {
    const ctx = { priorDoc: { title: "연 만들기", content: prior }, userMessage: "글을 다듬어 줘. 준비물은 빼지 말고.", turnFacts: {}, now: "2026-12-28T00:00:00Z" };
    const args = { title: "연 만들기", content: short };
    const first = await writeDocument.handler(ctx, args);
    expect(first).toMatchObject({ redo: true });
    expect(first.summary).toContain("실, 얼레");
    expect((await writeDocument.handler(ctx, args)).draft.content).toBe(short);
  });
  test("그래도 그대로 두었다고 한 답은 검사기에 빠진 것을 준다", async () => {
    const generate = jest.fn(async () => ({ text: "OK" }));
    const text = "안내를 한 장으로 줄였습니다. 준비물은 그대로 두었고, 만드는 순서는 한 문장으로 합쳤습니다. 문서 카드에서 보실 수 있습니다.";
    await matchDocAnswer({ text, draft: doc("연 만들기", short), prior, generate });
    expect(generate.mock.calls[0][0].messages[0].content).toContain("[그대로가 아닌 것] 「준비물」에서 빠진 것: 실, 얼레");
    await matchDocAnswer({ text, draft: doc("연 만들기", prior), prior: short, generate });
    expect(generate.mock.calls[1][0].messages[0].content).not.toContain("[그대로가 아닌 것]");
  });
});

describe("말한 수로 일부만 바꾸고 남긴 앞의 수(ch-19a)", () => {
  const prior = "- 5개 조별로 앉습니다.\n| 재료 | 5개 조별 합계 |\n6번 문항은 3개 묶음입니다.";
  const partly = prior.replace("5개 조별로", "8개 조별로");
  test("표 머리에 남은 것을 찾는다", () => {
    expect(leftoverCounts({ prior, content: partly, request: "8조로 늘었어. 8개 조별로 고쳐 줘" })).toEqual(["남아 있는 앞의 수 「5개 조별」(새 수 「8개 조별」)"]);
    expect(leftoverCounts({ prior, content: prior.replaceAll("5개", "8개"), request: "8개 조로" })).toEqual([]);
  });
  test("말하지 않은 수, 앞 수도 함께 말한 요청은 세지 않는다", () => {
    expect(leftoverCounts({ prior, content: partly, request: "8번을 어렵게 바꿔 줘" })).toEqual([]);
    expect(leftoverCounts({ prior, content: partly, request: "첫째 날은 8개 조, 둘째 날은 5개 조로" })).toEqual([]);
  });
});

describe("시트를 고친 답은 실제로 달라진 곳을 말한다(ch-24b)", () => {
  const sheet = (over = {}) => ({
    kind: "sheet", fresh: true, title: "독서 기록",
    ops: [{ op: "page", page: { name: "기록", title: "독서 기록", columns: ["이름", "3월(권)", "4월(권)"].map((label) => ({ label })), rows: [["누리", 3, 5, "=SUM(C6:D6)"], ["마음", 4, 2, "=SUM(C7:D7)"]], ...over } }],
  });
  const next = sheet({ title: "봄 독서 기록", columns: ["이름", "3월", "4월", "순위"].map((label) => ({ label })), rows: [["마음", 4, 2, "=SUM(C5:D5)"], ["누리", 3, 6, "=SUM(C6:D6)"]], total: ["평균", "=AVERAGE(C5:C6)"] });
  test("제목, 열, 줄 순서, 값, 맨 아래 줄을 견준다", () => {
    expect(sheetChanges(sheet(), next)).toEqual(["새 제목 「봄 독서 기록」", "새 열 「순위」", "값이 바뀐 줄 「누리」", "줄 순서가 「마음」, 「누리」 차례로 바뀜", "맨 아래 「평균」 줄을 새로 넣음"]);
    expect(sheetChanges(sheet(), sheet())).toEqual([]);
  });
  test("새로 만든 다른 시트는 견주지 않는다", () => {
    expect(sheetChanges(sheet(), sheet({ rows: [["하늘", 1, 1], ["바다", 2, 2]] }))).toEqual([]);
  });
  test("모델에 주는 사실과 바로 끝내는 답에 모두 싣는다", () => {
    const turn = sourceDraftTurn({ skillId: "sheet-draft", basis: "talk" }, { priorSources: { sheet: sheet() } }, "");
    const done = sourceDraftDone(turn, { text: "「봄 독서 기록」 시트를 만들었습니다.", draft: next }, { alone: true, language: "ko" });
    expect(done.note).toContain("맨 아래 「평균」 줄을 새로 넣음");
    expect(done.endWith).toContain("앞 초안과 달라진 곳: 새 제목 「봄 독서 기록」");
  });
});

describe("고친 문서를 낸 뒤의 빈 호출(ch-07a)", () => {
  const ctxOf = () => ({ priorDoc: { title: "정산", content: "# 정산\n\n- 대여: 바퀴 의자" }, userMessage: "대여를 천막으로 바꿔 줘", turnFacts: {}, now: "2026-12-28T00:00:00Z" });
  const edits = [{ find: "바퀴 의자", replace: "천막" }];
  test("돌려보내지 않고, 답에 적지 말라고 한다", async () => {
    const ctx = ctxOf();
    expect((await editDocument.handler(ctx, { edits })).draft.content).toContain("천막");
    const empty = await editDocument.handler(ctx, {});
    expect(empty.redo).toBeUndefined();
    expect(empty.error).toBeUndefined();
    expect(empty.guide).toContain("답에 적지 말고");
  });
  test("아직 낸 문서가 없거나 뒤의 고침이 어긋났으면 전처럼 다시 부르게 한다", async () => {
    const ctx = ctxOf();
    expect(await editDocument.handler(ctx, {})).toMatchObject({ redo: true });
    await editDocument.handler(ctx, { edits });
    await editDocument.handler(ctx, { edits: [{ find: "없는 글", replace: "새 글" }] });
    expect(await editDocument.handler(ctx, {})).toMatchObject({ redo: true });
  });
  test("제 실수로 부른 호출 이야기만 답에서 뺀다", () => {
    expect(withoutInnerTalk("대여를 천막으로 고쳤습니다. 뒤의 오류는 제가 보낸 빈 호출 때문이었습니다. 합계는 그대로입니다.")).toBe("대여를 천막으로 고쳤습니다. 합계는 그대로입니다.");
    for (const text of ["알림을 보내려고 호출했지만 실패해 보내지 못했습니다.", "빈 호출이 한 번 있었습니다."]) expect(withoutInnerTalk(text)).toBe(text);
    const lesson = "빈 호출은 인자 없이 함수를 부르는 것입니다. 예를 들면 이렇습니다.";
    expect(withoutInnerTalk(lesson, "함수 호출을 설명해 줘")).toBe(lesson);
  });
});

describe("이름을 고쳐 다시 낸 문서(ch-22d)", () => {
  const old = doc("독서 과제 계획", "# 독서 과제 안내\n\n- 기한: 금요일\n- 점수: 10점");
  test("앞 글의 본문 제목이 새 글의 이름이면 카드를 하나만 둔다", () => {
    expect(withEarlier(old, doc("독서 과제 안내", "# 독서 과제 안내\n\n- 기한: 금요일")).earlier).toBeUndefined();
  });
  test("짝이 되는 두 문서와 다른 글은 둘 다 둔다", () => {
    expect(withEarlier(doc("분수 활동지 학생용", "# 분수 활동지\n\n1번"), doc("분수 활동지", "# 분수 활동지\n\n1번 답")).earlier).toHaveLength(1);
    expect(withEarlier(old, doc("독서 과제 채점표", "# 독서 과제 채점표\n\n10점")).earlier).toHaveLength(1);
  });
});
