/** 고친 턴의 답과 실제 앞뒤 판(2026-12-28 #2847 28~31묶음). */
import { editCheck } from "../draftEdit.js";
import { absentQuotes, leftoverValues, notShorterLine } from "../editTruth.js";

const PRIOR = "이동 수단: 45인승 버스 2대\n| 버스 | 45인승 2대 | 1,800,000원 |";

describe("앞 값이 남은 곳", () => {
  test("표만 새 값으로 바꾸고 본문에 앞 값을 남기면 알린다", () => {
    const next = PRIOR.replace("| 45인승", "| 40인승");
    expect(leftoverValues({ prior: PRIOR, next, request: "버스는 40인승으로 바꿔 줘" })).toEqual([{ left: "45인", now: "40인" }]);
    expect(editCheck({ prior: { content: PRIOR }, content: next, request: "버스는 40인승으로 바꿔 줘" }).problems.join()).toContain("45인");
  });
  test("모두 바꿨거나, 남겨 두라고 했거나, 여러 곳에 저마다 쓰는 단위면 말하지 않는다", () => {
    expect(leftoverValues({ prior: PRIOR, next: PRIOR.replaceAll("45", "40"), request: "40인승으로" })).toEqual([]);
    expect(leftoverValues({ prior: PRIOR, next: PRIOR.replace("| 45", "| 40"), request: "표만 40인승으로, 본문 45인승은 그대로" })).toEqual([]);
    expect(leftoverValues({ prior: "도입 10분, 정리 10분", next: "도입 15분, 정리 10분", request: "도입을 15분으로" })).toEqual([]);
  });
});

describe("시각과 한 자리 수", () => {
  test("도착 시각을 고치고 세부 운영에 앞 시각을 남기면 알린다", () => {
    const prior = "- 정상 도착: 10:30\n3. 등산 (08:30~10:30)";
    const next = prior.replace("도착: 10:30", "도착: 11:00");
    expect(leftoverValues({ prior, next, request: "도착 시각은 걸리는 시간대로 고쳐 줘" })).toEqual([{ left: "10:30", now: "11:00" }]);
    expect(leftoverValues({ prior, next: prior.replaceAll("10:30", "11:00"), request: "도착 시각을 고쳐 줘" })).toEqual([]);
  });
  test("모둠 수는 이번 말이 새 수를 줬을 때만 센다", () => {
    const prior = "| 준비물 | 6모둠 합계 |\n6모둠으로 나눈다";
    const next = prior.replace("6모둠으로", "7모둠으로");
    expect(leftoverValues({ prior, next, request: "7모둠으로 늘었어" })).toEqual([{ left: "6모", now: "7모" }]);
    expect(leftoverValues({ prior, next, request: "모둠을 하나 늘려 줘" })).toEqual([]);
  });
});

describe("줄였다는 말", () => {
  test("글이 줄지 않았으면 두 글자 수를 말한다", () => {
    expect(notShorterLine({ prior: "가".repeat(671), content: "가".repeat(709) })).toContain("671자에서 709자");
    expect(notShorterLine({ prior: "가".repeat(671), content: "가".repeat(400) })).toBe("");
    expect(notShorterLine({ prior: "", content: "가" })).toBe("");
  });
});

test("답이 따옴표로 적었지만 문서와 사용자 말에 없는 말만 고른다", () => {
  const text = "'그다음 날'을 '개학 후 첫 이용일'로 바꿨습니다. 「연체 안내」는 그대로입니다.";
  expect(absentQuotes({ text, content: "그다음 날부터 이용합니다\n## 연체 안내", known: "" })).toEqual(["개학 후 첫 이용일"]);
});
