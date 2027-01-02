/** 미리 보기의 예시: 이름, 규칙, 종류 차례로 찾고, 모르면 비운다. 영어 템플릿에는 한국어가 섞이지 않는다. */
import { answerOf, chosenOf, examplesOf, namedExample, optionsOf } from "./examples";
import { EN } from "./en";

const KO = examplesOf("ko");

test("템플릿의 언어로 고르고, 언어가 없으면 한국어다", () => {
  expect(examplesOf("en")).toBe(EN);
  expect(examplesOf()).toBe(KO);
});

test("영어 예시에 한글이 없다(칸을 찾는 이름은 자료의 이름이라 한글일 수 있다)", () => {
  const { patterns, people, ...named } = EN;
  const shown = Object.values(named).flatMap((group) => Object.values(group));
  expect(JSON.stringify([people, shown])).not.toMatch(/[가-힣]/);
  patterns.forEach(([, , make]) => expect(make("1") ?? "").not.toMatch(/[가-힣]/));
});

test("선택지가 있으면 그 가운데서 고르고, 여럿 고르는 칸은 둘을 고른다", () => {
  const options = ["가", { label: "나" }, { text: "다" }, ""];
  expect(optionsOf({ options })).toEqual(["가", "나", "다"]);
  expect(answerOf(KO, { type: "select", label: "장소", options }, 1)).toBe("나");
  expect(chosenOf({ type: "checkbox", options }, 2)).toEqual(["다", "가"]);
});

test("이름으로 찾고, 없으면 종류로, 그래도 없으면 비운다", () => {
  const [first, second] = KO.fields["책 제목"];
  expect(answerOf(KO, { type: "text", label: " 책 제목 " })).toBe(first);
  expect(answerOf(KO, { type: "text", label: "책 제목" }, 1)).toBe(second);
  expect(answerOf(KO, { type: "date", label: "모르는 칸" })).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(answerOf(KO, { type: "text", label: "모르는 칸" })).toBe("");
  expect(answerOf(KO, {})).toBe("");
  // 사람을 고르는 칸은 이름을 몰라도 사람 이름으로 채운다(영어 템플릿의 「Student」가 비어 있었다)
  expect(answerOf(examplesOf("en"), { type: "userSelect", label: "Student" }, 1)).toBe(examplesOf("en").people[1]);
});

test("시간표의 칸과 주차처럼 번호가 붙은 이름도 채운다", () => {
  expect(answerOf(KO, { type: "text", label: "월1" })).toMatch(/^\S+ \S+$/);
  expect(answerOf(KO, { type: "text", label: "월1" })).not.toBe(answerOf(KO, { type: "text", label: "화1" }));
  expect(answerOf(KO, { type: "text", label: "월별 계획" })).toBe("");
  expect(answerOf(KO, { type: "text", label: "2주차 학습 내용" })).toBe("자료 찾기");
  expect(answerOf(KO, { type: "text", label: "99주차 학습 내용" })).toBe("");
  expect(answerOf(KO, { type: "text", label: "1학기 성취도" })).toBe("A");
});

test("생활기록부의 자료 이름은 학기와 셈하는 법을 떼고 찾는다", () => {
  expect(namedExample(KO, "1학기/단위수[합산]")).toBe("4");
  expect(namedExample(KO, "2학기/이수여부")).toBe("이수");
  expect(namedExample(KO, "시간[합산]")).toBe("12");
});

test("이름을 모르는 AI 챗봇·응답 문서 칸도 빈 상자로 두지 않는다", () => {
  [KO, EN].forEach((examples) => {
    expect(answerOf(examples, { type: "aiChat", label: "AI 학습 도우미" })).toBeTruthy();
    expect(answerOf(examples, { type: "docResponse", label: "실습 결과" })).toBeTruthy();
  });
});
