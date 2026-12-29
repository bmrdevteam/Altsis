/** 연습 50문제에서 두 번 다 0점이던 문제의 원인(2026-12-28 full1·full2). */
import { tableSidesNote } from "../rules/tableSides.js";
import { perWhomNote } from "../rules/perWhom.js";
import { docSlipsNote, peopleSumNote, wrongPeopleSum } from "../rules/peopleSums.js";
import { polishAnswer } from "../../agent/outputCheck.js";
import { statedLength } from "../../core/docLength.js";
import { docCountLine } from "../../core/charCount.js";
import { lessonTimingGap, periodMinutes } from "../../core/docContracts.js";
import { charCountNote } from "../../core/answerCare.js";

describe("표의 위·옆", () => {
  test("위로 갈 것을 머리줄로 말해 준다", () => {
    const first = tableSidesNote({ message: "컴퓨터실 사용 시간표 만들어 줘. 요일이 위로, 교시가 옆으로. 1~5교시." });
    expect(first).toContain("| 교시 | 요일 값 1 |");
    expect(tableSidesNote({ message: "가로세로를 바꿔 줘. 교시가 위로 가게." })).toContain("교시 값 1");
    expect(tableSidesNote({ message: "교시가 위로 가게 해 줘", doc: "| 요일 | 1 |\n|---|---|\n| 월 | - |" })).toContain("교시 값 1");
  });
  test("표 이야기가 아니면 붙지 않는다", () => {
    expect(tableSidesNote({ message: "사진이 위로 올라가게 해 줘" })).toBe("");
    expect(tableSidesNote({ message: "표로 정리해 줘" })).toBe("");
  });
});

describe("무엇마다의 수인지", () => {
  test("앞 문서의 기준을 옮겨 준다", () => {
    const note = perWhomNote({ message: "1~2학년 아이들이 읽을 것도 하나 써 줘. 아주 쉬운 말로.", sources: ["| 교환 권수 | **한 집당 5권** |", "처음엔 한 집에 10권까지"] });
    expect(note).toContain("「한 집당 5권」");
  });
  test("기준이 없거나 글을 쓰는 말이 아니면 붙지 않는다", () => {
    expect(perWhomNote({ message: "안내문 써 줘", sources: ["4월 23일 10시", undefined] })).toBe("");
    expect(perWhomNote({ message: "고마워", sources: ["한 집당 5권"] })).toBe("");
  });
});

describe("반별 인원의 합", () => {
  test("어긋난 합을 알린다", () => {
    expect(wrongPeopleSum("- 1반 24명, 2반 23명, 3반 25명 해서 74명, 강당")).toEqual({ said: 74, real: 72 });
    expect(wrongPeopleSum("대상: 고등학교 2학년 1반 24명, 2반 23명, 3반 25명 (총 74명)")).toEqual({ said: 74, real: 72 });
    expect(wrongPeopleSum("| 인원 | 74명 (1반 24, 2반 23, 3반 25) |")).toEqual({ said: 74, real: 72 });
    expect(wrongPeopleSum("전교생 148명 (1학년 47, 2학년 52, 3학년 51)")).toEqual({ said: 148, real: 150 });
    expect(peopleSumNote("1반 24명, 2반 23명, 3반 25명 해서 74명")).toContain("72명");
  });
  test("맞거나 다른 것을 센 수면 말하지 않는다", () => {
    expect(wrongPeopleSum("1반 24명, 2반 23명 모두 47명")).toBeNull();
    expect(wrongPeopleSum("1반 3명, 2반 4명 결석, 전체 50명")).toBeNull();
    expect(wrongPeopleSum("1학년 2반 총 25명, 3월 4일")).toBeNull();
  });
  test("앞 문서에 남은 시간당 값과 인원을 함께 고치게 한다", () => {
    const doc = "- 일시: 10:00~12:00\n- 1반 24명, 2반 23명, 3반 25명 (총 74명)\n- 시간당 80,000원 × 3시간 = 240,000원";
    const note = docSlipsNote("7일이 맞고 수요일이네. 시간도 10시~12시가 맞아. 인원은 반별 숫자가 맞고. 고쳐 줘.", doc);
    expect(note).toContain("72명");
    expect(note).toContain("2시간");
    expect(docSlipsNote("제목 바꿔 줘", "1반 24명, 2반 23명 (총 47명)")).toBe("");
  });
});

describe("답의 글자 수와 요일", () => {
  test("공백을 뺀 수를 문서 전체 길이로 바꾸지 않는다", () => {
    const text = "본문은 공백 포함 461자, 공백을 뺀 343자입니다.";
    expect(statedLength({ text, content: "가".repeat(495), prior: "가".repeat(480) })).toBe(text);
    expect(statedLength({ text: "본문은 공백을 포함해 415자, 공백을 빼면 305자입니다.", content: "가".repeat(441) })).toContain("415자, 공백을 빼면 305자");
  });
  test("문서 본문의 두 수를 세어 준다", () => {
    const line = docCountLine("# 제목\n\n가 나다\n\n| 낱말 | 뜻 |\n|---|---|\n| 가 | 나 |");
    expect(line).toContain("공백 포함 4자, 공백 제외 3자");
    expect(charCountNote("본문이 지금 몇 자인지도 알려 줘", true, line)).toContain("공백 제외 3자");
  });
  test("사용자가 잘못 적은 요일을 따온 말은 그대로 둔다", () => {
    const now = new Date("2026-12-28T03:00:00Z");
    const request = "2027년 4월 7일(목) 10:00";
    const out = polishAnswer("「2027년 4월 7일(목)」은 실제로는 수요일입니다. 행사는 2027년 4월 7일(목)에 합니다.", { now, zone: "Asia/Seoul", request });
    expect(out).toContain("「2027년 4월 7일(목)」은 실제로는 수요일");
    expect(out).toContain("행사는 2027년 4월 7일(수)에");
    expect(polishAnswer("2027년 4월 7일(목)은 목요일이 아니라 수요일입니다.", { now, zone: "Asia/Seoul", request })).toContain("4월 7일(목)은 목요일이 아니라");
  });
});

describe("수업 한 차시의 길이", () => {
  const schoolName = "햇살중학교";
  test("단계마다 준 시간의 합이 학교급의 기본보다 먼저다", () => {
    const request = "시조 형식 수업안 써 줘. 도입 5분·전개 30분·정리 15분.";
    expect(periodMinutes({ request, schoolName })).toBe(50);
    expect(lessonTimingGap("| 도입 | 5분 |\n| 전개 | 30분 |\n| 정리 | 15분 |", { request, schoolName })).toBeNull();
  });
  test("차시마다 따로 적었으면 판단하지 않고, 적은 시간이 있으면 그대로 따른다", () => {
    expect(periodMinutes({ request: "1차시 도입 5분 전개 35분 정리 10분, 2차시 도입 5분 전개 25분 정리 20분", schoolName })).toBeNull();
    expect(periodMinutes({ request: "40분 수업", schoolName })).toBe(40);
    expect(periodMinutes({ request: "수업안 써 줘. 도입은 5분", schoolName })).toBe(45);
  });
});
