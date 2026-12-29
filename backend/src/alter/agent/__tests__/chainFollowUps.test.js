/** 이어서 고치는 문제 50개(2026-12-28 chain1)에서 쓸 수 없는 답이 나온 까닭들. 같은 꼴의 다른 내용으로 확인한다. */
import { polishDraft } from "../outputCheck.js";
import { fixCharCounts } from "../../core/charCount.js";
import { requestLanguage } from "../../core/docContracts.js";
import { pointsIntoDoc, priorDocFromHistory } from "../../core/draftEdit.js";
import { leftoverValues, notShorterLine } from "../../core/editTruth.js";
import { givenSchool } from "../../core/givenSchool.js";
import { givenSumProblems } from "../../core/givenSums.js";
import { shortenMiss } from "../../core/docLength.js";
import { unwrittenEdit } from "../../core/unwrittenEdit.js";
import { asksShorter, shortGoal } from "../../routing/rules/intoDoc.js";
import { givenAskFirst } from "../../tools/lib/givenAskGuard.js";

const NOW = new Date("2026-12-28T08:00:00Z");
const polish = (content, heard, title = "학사 일정") => polishDraft({ kind: "document", title, content }, { now: NOW, request: "표로 만들어 줘", heard }).content;

test("되묻기 보기 줄은 앞 문서 본문이 아니다", () => {
  const row = (tail) => [{ role: "assistant", content: `만들었어요.\n\n[작성한 문서「이용 안내」. 버튼]\n# 이용 안내\n\n끝 줄${tail}` }];
  expect(priorDocFromHistory(row("\n[보인 보기] 22:30 / 23:00")).content).toBe("# 이용 안내\n\n끝 줄");
  expect(priorDocFromHistory(row("\n\n[확인 카드: 사용자가 눌러 반영함]")).content).toBe("# 이용 안내\n\n끝 줄");
  expect(priorDocFromHistory(row("")).content).toBe("# 이용 안내\n\n끝 줄");
});

test("지난해 일정을 다음 해 표로 옮기면 맞게 적은 요일을 지난해 요일로 바꾸지 않는다", () => {
  const heard = "지난해 일정을 2027년 표로 바꿔 줘. 입학식 2026년 3월 4일(수)";
  expect(polish("| 입학식 | 3월 4일(목) | 목요일 |", heard)).toContain("3월 4일(목)");
  expect(polish("| 입학식 | 3월 4일 | 목요일 |", heard)).not.toContain("(수)");
  expect(polish("입학식은 2026년 3월 4일(목)입니다.", "입학식 2026년 3월 4일")).toContain("(수)");
});

test("「영어로 말하는」은 영어 문서를 부탁한 말이 아니다", () => {
  for (const said of ["계획서를 바꿔 줘. 기대 효과: 영어로 말하는 자신감을 기른다", "영어로 말하기 대회 안내문 써 줘", "영어로 소개하는 활동 계획 써 줘"]) expect(requestLanguage(said)).toBe("ko");
  for (const said of ["영어로 써 줘", "안내문을 영어로 바꿔 줘", "영어로 재미있는 이야기 써 줘", "영어로 된 안내문 만들어 줘", "영문으로도 하나 줘"]) expect(requestLanguage(said)).toBe("en");
});

test("절반으로 줄이라는 말은 절반을 잣대로 본다", () => {
  for (const said of ["지금의 절반으로 줄여 줘", "반으로 줄여 줘", "한 장에 들어가게 줄여 줘", "두 쪽 분량으로 줄여 줘"]) expect(asksShorter(said)).toBe(true);
  for (const said of ["예산을 반으로 줄여 줘", "인원은 절반으로 줄이고 다시 써 줘"]) expect(asksShorter(said)).toBe(false);
  expect(shortGoal("절반으로 줄여 줘")).toBe(0.5);
  expect(shortGoal("짧게 줄여 줘")).toBe(0.6);
  // 「한 장으로」는 앞 문서가 몇 장인지에 맞춘다(2026-12-29 ch-14b).
  const threePages = Array.from({ length: 130 }, (_, i) => `- 활동 ${i}`).join("\n");
  expect(shortGoal("한 장으로 줄여 줘", threePages)).toBeCloseTo(48 / 130);
  expect(shortGoal("한 장에 들어가게 줄여 줘", "- 짧은 글")).toBe(0.6);
  expect(shortGoal("두 장으로 줄여 줘", threePages)).toBe(0.6);
  const [long, some, half] = [1000, 750, 550].map((n) => "가".repeat(n));
  expect(shortenMiss(long, some, 0.5)).toEqual({ before: 1000, after: 750, want: 500 });
  expect(shortenMiss(long, some)).toBeNull();
  expect(shortenMiss(long, half, 0.5)).toBeNull();
  expect(notShorterLine({ prior: long, content: some, goal: 0.5 })).toContain("25% 줄임");
  expect(notShorterLine({ prior: long, content: half, goal: 0.5 })).toBe("");
});

test("우리 학교라고 말한 이름으로 보낸다", () => {
  const given = "이웃 학교 통신문인데 우리 물빛고등학교 것으로 바꿔 줘.\n[도서관 이용 안내]\n가온고등학교 학부모님께\n가온고등학교장";
  expect(givenSchool(given, "시험용 햇살중학교")).toBe("물빛고등학교");
  expect(givenSchool("우리 햇살중학교 안내문 써 줘", "시험용 햇살중학교")).toBe("");
  expect(givenSchool("우리 중학교 안내문 써 줘", "시험용 햇살중학교")).toBe("");
});

test("셋을 곱한 줄의 셈도 바르게 본다", () => {
  const rows = "교재비: 30명 × 10,000원 = 300,000원\n간식비: 30명 × 2,000원 × 4일 = 240,000원\n합계: 540,000원";
  expect(givenSumProblems(rows)).toEqual([]);
  expect(givenSumProblems(rows.replace("240,000", "250,000"))[0]).toContain("30×2,000×4");
});

test("셈해서 바뀐 큰 금액의 앞 값이 남으면 알린다", () => {
  const prior = "잔액 43,000원\n\n- 잔액 43,000원은 추후 확인";
  expect(leftoverValues({ prior, next: "잔액 32,000원\n\n- 잔액 43,000원은 추후 확인", request: "두 명 더 왔어" })).toEqual([{ left: "43,000원", now: "32,000원" }]);
  expect(leftoverValues({ prior, next: "잔액 32,000원\n\n- 잔액 32,000원은 추후 확인", request: "두 명 더 왔어" })).toEqual([]);
});

test("실제보다 길게 말한 글자 수를 센 수로 바꾼다", () => {
  const body = "실험을 세 번 되풀이하며 오차를 줄임. ".repeat(8).trim();
  const said = `세특 초안입니다(공백 포함 약 400자).\n\n${body}`;
  expect(fixCharCounts(said)).toContain(`약 ${Math.round(body.length / 10) * 10}자`);
  expect(fixCharCounts(said.replace("400", "170"))).toContain("약 170자");
});

describe("고칠 문서가 있으면 고친다", () => {
  const prior = { title: "문항 분류표", content: "| 영역 | 수 |\n|---|---|\n| 지식 | 10 |\n| 적용 | 5 |" };
  const message = "지식 3문항을 빼고 적용 2문항을 늘려 줘";
  const byName = new Map([["write_document", { readOnly: true }]]);
  test("고칠 곳을 문서의 낱말로 가리킨 말", () => {
    expect(pointsIntoDoc(message, prior)).toBe(true);
    expect(pointsIntoDoc("내일 비 와?", prior)).toBe(false);
    expect(pointsIntoDoc("지식 적용 문항으로 새로 만들어 줘", prior)).toBe(false);
  });
  test("고친 표를 답에만 적으면 문서에 넣게 한다", () => {
    const text = "바꾼 표입니다.\n\n| 영역 | 수 |\n|---|---|\n| 지식 | 7 |\n| 적용 | 7 |\n\n다시 만들까요?";
    expect(unwrittenEdit({ text, message, prior, called: [], byName })[0].why).toContain("답에만");
    expect(unwrittenEdit({ text: "지식을 뺄까요?", message, prior, called: [], byName })).toEqual([]);
  });
  test("고치는 방법을 되묻지 않게 한 번만 돌려보낸다", () => {
    const ctx = { userMessage: message, priorDoc: prior, turnFacts: {} };
    expect(givenAskFirst(ctx).summary).toContain("되묻지 말고");
    expect(givenAskFirst(ctx)).toBeNull();
    expect(givenAskFirst({ ...ctx, userMessage: "성취기준 번호랑 예상 정답률도 넣어 줘", turnFacts: {} }).summary).toContain("되묻지 말고");
    expect(givenAskFirst({ ...ctx, turnFacts: { docNow: prior } })).toBeNull();
  });
});
