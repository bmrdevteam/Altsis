/** 등급처럼 짧은 값을 고르는 평가 항목의 값별 인원 */
import { levelLine, levelsOf } from "../lib/levelCounts.js";

const rows = (values) => values.map((value, i) => ({ name: `학생${i + 1}`, value }));

test("값마다 몇 명인지와 누구인지 세고 빈칸은 뺀다", () => {
  const levels = levelsOf(rows(["B", "A", "B", "", null, "A", "B", "C"]));
  expect(levels.map(({ value, n }) => [value, n])).toEqual([["A", 2], ["B", 3], ["C", 1]]);
  const one = [{ classTitle: "국어", label: "성취도", levels, left: 2 }];
  expect(levelLine(one)).toContain("국어 「성취도」 A 2명, B 3명, C 1명, 빈칸 2명");
  expect(levelLine(one, { names: true })).toContain("A 2명(학생2, 학생6)");
});

test.each([
  ["점수", ["90", "80", "90", "80"]],
  ["글", ["글을 읽고 근거를 들어 의견을 잘 말함", "발표를 잘함", "발표를 잘함"]],
  ["제각각인 짧은 말", ["성실함", "꼼꼼함", "활발함", "차분함"]],
  ["두 명뿐", ["A", "A"]],
  ["빈 항목", ["", null]],
])("%s은 등급으로 세지 않는다", (_name, values) => {
  expect(levelsOf(rows(values))).toBeUndefined();
  expect(levelLine([])).toBe("");
});
