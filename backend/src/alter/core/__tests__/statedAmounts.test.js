import { missingStatedScores, statedScores } from "../statedAmounts.js";

describe("사용자가 말한 점수가 카드에 있는가(2026-12-12 햇살중: 문항당 4점이 카드에 1점)", () => {
  test("말에 적힌 점수를 찾고, 바꾸기 전 값은 뺀다", () => {
    expect(statedScores("서술형은 루브릭으로, 나머지는 문항당 4점으로")).toEqual(["4"]);
    expect(statedScores("지금 1점인 걸 4점으로, 만점 20점")).toEqual(["4", "20"]);
    // 「5점 척도」는 문항 꼴이지 점수가 아니다(기준선 8회차 설문 만들기).
    expect(statedScores("5점 척도 문항 6개와 자유 의견 1개")).toEqual([]);
    expect(statedScores("5점척도로, 문항당 2점")).toEqual(["2"]);
    expect(statedScores("2학년 과학 3반")).toEqual([]);
  });

  test("카드에 없는 점수만 돌려준다", () => {
    const card = "1번 직접 점수 1점 2번 직접 점수 1점 5번 루브릭(최고 100점)";
    expect(missingStatedScores("나머지는 문항당 4점으로", card)).toEqual(["4"]);
    expect(missingStatedScores("나머지는 문항당 4점으로", "1번 직접 점수 4점, 총 14점")).toEqual([]);
    expect(missingStatedScores("만점 20점", "총 120점")).toEqual(["20"]);
    // 카드는 합계만 적어도 문항 배점이 입력에 있으면 빠진 것이 아니다. 점수 칸이 아닌 수는 세지 않는다.
    expect(missingStatedScores("3문항(각 20점)", "자동 채점 60점", { questions: [{ points: 20 }, { points: 20 }, { points: 20 }] })).toEqual([]);
    expect(missingStatedScores("3문항(각 20점)", "자동 채점 3점", { minutes: 20, questions: [{ points: 1 }] })).toEqual(["20"]);
    expect(missingStatedScores("내일 회의 잡아 줘", card)).toEqual([]);
  });
});
