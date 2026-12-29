import { leftFacts, leftLine, leftTable, withCourseTotals } from "../defs/getCourseEvaluations.tool.js";
import { mustSayLines } from "../../core/counts.js";

describe("평가 현황의 남은 입력 합계(2026-12-11 측정: 남은 수가 답에서 사라짐)", () => {
  test("교사 몫과 학생 몫을 나눠 센다", () => {
    const courses = [
      { items: [{ label: "성취도", filled: 20, left: 4 }, { label: "자기평가", by: "학생", filled: 18, left: 6 }] },
      { items: [{ label: "성취도", filled: 10, left: 0 }] },
    ];
    expect(leftLine(courses)).toBe(
      "남은 입력: 교사 입력 4개, 학생 입력 6개. 수업별 수는 teacherLeft·studentLeft를 그대로 쓰세요(더하지 마세요). "
    );
  });

  test("남은 것이 없으면 없다고 말한다", () => {
    expect(leftLine([{ items: [{ label: "성취도", filled: 3, left: 0 }] }])).toBe("남은 입력 없음. ");
    expect(leftLine([])).toBe("남은 입력 없음. ");
  });

  test("수업마다 남은 칸 합계를 붙여, 수업별 수의 합이 문장 합계와 같다(2026-12-11 4차 측정: 123칸 vs 99칸)", () => {
    const courses = withCourseTotals([
      { classTitle: "진로역량", items: [{ label: "멘토평가", left: 24 }, { label: "점수", left: 24 }, { label: "평가", left: 24 }, { label: "자기평가", by: "학생", left: 21 }] },
      { classTitle: "우주정거장", items: [{ label: "평가", left: 27 }] },
    ]);
    expect(courses.map((c) => [c.teacherLeft, c.studentLeft])).toEqual([[72, 21], [27, 0]]);
    expect(leftLine(courses)).toContain("교사 입력 99개");
  });
});


describe("남은 입력 합계는 답이 꼭 전할 사실", () => {
  test("교사·학생 입력 합계를 한 줄로, 남은 것이 없으면 내지 않는다", () => {
    const courses = [
      { items: [{ label: "점수", left: 4 }, { label: "자기평가", by: "학생", left: 2 }] },
      { items: [{ label: "평가", left: 3 }] },
    ];
    expect(mustSayLines(leftFacts(courses))).toEqual(["남은 입력: 교사 입력 7개, 학생 입력 2개"]);
    expect(leftFacts([{ items: [{ label: "점수", left: 0 }] }])).toEqual([]);
  });
});

test("수업별 표는 코드가 만들고 학생 열을 지킨다(2026-12-11 8차: 학생 열이 빠진 목록)", () => {
  const courses = [
    { classTitle: "진로역량", enrolled: 24, items: [{ left: 72 }, { by: "학생", left: 21 }] },
    { classTitle: "우주|정거장", enrolled: 9, items: [{ left: 27 }, { by: "학생", left: 8 }] },
  ];
  expect(leftTable(courses)).toBe(
    "| 수업 | 수강 | 교사 입력 남음 | 학생 입력 남음 |\n|---|---|---|---|\n| 진로역량 | 24명 | 72개 | 21개 |\n| 우주/정거장 | 9명 | 27개 | 8개 |"
  );
  expect(leftTable([courses[0]])).toBe("");
  expect(leftTable(courses.map((c) => ({ ...c, items: [{ left: 1 }] })))).not.toContain("학생 입력 남음");
});
