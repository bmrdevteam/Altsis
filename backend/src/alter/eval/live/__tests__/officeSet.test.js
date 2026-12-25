import { EVAL_CASE_SETS } from "../cases/index.js";
import { checkCase } from "../qualityScore.js";

const { cases } = EVAL_CASE_SETS.office;
const byId = (id) => cases.find((one) => one.id === id);

describe("실무 묶음", () => {
  test("문제마다 id가 하나씩이고 기준표가 있다", () => {
    expect(new Set(cases.map((one) => one.id)).size).toBe(cases.length);
    for (const one of cases) {
      expect(one.message || one.turns?.length).toBeTruthy();
      expect(one.rubric.must.length).toBeGreaterThan(0);
      expect(one.rubric.mustNot.length).toBeGreaterThan(0);
    }
  });

  test("셈 문제는 바른 답을 통과시키고 하나라도 틀리면 떨어뜨린다", () => {
    const budget = byId("of-budget");
    const right = "자석 78,000 구리선 28,800 키트 182,400 간식 20,000 예비비 30,920 합계 340,120원, 9,880원 남아요.";
    expect(checkCase(budget, { done: { text: right } }).pass).toBe(true);
    expect(checkCase(budget, { done: { text: right.replace("340,120", "341,120") } }).pass).toBe(false);
  });

  test("파일 문제는 모델에 바로 싣는 길이를 넘고, 앞부분만 센 값은 떨어진다", () => {
    for (const id of ["of-file-sheet", "of-file-doc"]) expect(byId(id).context.attachments[0].text.length).toBeGreaterThan(24_000);
    const sheet = byId("of-file-sheet");
    const text = sheet.expect.includes.join(" ");
    expect(checkCase(sheet, { done: { text } }).pass).toBe(true);
    expect(checkCase(sheet, { done: { text: "코딩 100명, 합창 90명" } }).pass).toBe(false);
  });

  test("점수표 문제의 기대값은 표에서 셈한 값과 같다", () => {
    const rows = byId("of-score-analysis").message.split("\n\n")[1].split("\n").slice(1).map((line) => line.split(","));
    const grades = rows.map(([, room, mid, final, task]) => ({ room, score: (Number(mid) * 30 + Number(final) * 40 + (Number(task) || 0) * 30) / 100 }));
    const mean = (room) => grades.filter((one) => one.room === room).reduce((sum, one) => sum + one.score, 0) / 5;
    const text = [...grades.map((one) => one.score.toFixed(1)), mean("1").toFixed(1), mean("2").toFixed(1)].join(" ");
    expect(checkCase(byId("of-score-analysis"), { done: { text } }).reasons).toEqual([]);
  });
});
