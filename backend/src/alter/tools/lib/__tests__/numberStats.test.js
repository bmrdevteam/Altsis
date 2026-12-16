import { numberStats } from "../courseEvaluations.js";

describe("numberStats: 점수 항목의 평균은 코드가 센다", () => {
  test("입력된 값이 모두 숫자면 평균·최저·최고", () => {
    expect(numberStats([80, "90", "", null, 75.5])).toEqual({ average: 81.8, min: 75.5, max: 90 });
  });
  test("글 평가가 섞이거나 입력이 없으면 세지 않는다", () => {
    expect(numberStats(["우수", 90])).toEqual({});
    expect(numberStats(["", null])).toEqual({});
  });
});

describe("averageLine: 평균이 여럿이면 되묻게 한다", () => {
  test("하나면 그 평균만, 여럿이면 이름들로 되묻기", async () => {
    const { averageLine } = await import("../../defs/getCourseEvaluations.tool.js");
    const one = [{ classTitle: "과학", items: [{ label: "기말", filled: 20, average: 81.5, min: 50, max: 100 }, { label: "세특", filled: 20 }] }];
    expect(averageLine(one)).toContain("과학 「기말」 평균 81.5점");
    expect(averageLine(one)).not.toContain("되물으세요");
    const two = [...one, { classTitle: "수학", items: [{ label: "중간", filled: 18, average: 70, min: 40, max: 95 }] }];
    expect(averageLine(two)).toContain("점수 평균 2개");
    expect(averageLine(two)).toContain("되물으세요");
    expect(averageLine([{ classTitle: "국어", items: [{ label: "세특", filled: 3 }] }])).toBe("");
  });
});
