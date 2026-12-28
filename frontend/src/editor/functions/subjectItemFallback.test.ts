import { fillSubjectItems } from "./subjectItemFallback";

const dbData = { s: { subjectItemBases: { "과목/영어": "과목" } } };
const rows = [{ 과목: "세계사", "과목/영어": "" }, { 과목: "음악", "과목/영어": "Music" }, { 과목: "대수", "과목/영어": null }];
const shown = (...args: Parameters<typeof fillSubjectItems>) => fillSubjectItems(...args).map((row) => row["과목/영어"]);

test("비어 있는 항목에 원래 이름을 넣고, CELL 필터가 비운 칸은 그대로 둔다", () => {
  expect(shown(rows, dbData, "s//evaluation")).toEqual(["세계사", "Music", null]);
  expect(rows[0]["과목/영어"]).toBe("");
});

test("빈칸으로 두기로 했거나 항목이 없는 자료면 바꾸지 않는다", () => {
  expect(shown(rows, dbData, "s//evaluation", "blank")).toEqual(["", "Music", null]);
  expect(shown(rows, { s: {} }, "s//evaluation")).toEqual(["", "Music", null]);
  expect(shown(rows, dbData, "s//archive//기록")).toEqual(["", "Music", null]);
});
