import type { TSubjectItems } from "types/subjectItems";
import { guessItemColumns, importSheet, itemValuesOf, namesForNewLabels, NO_ITEMS, sheetOf } from "./subjectItems";

const value = (label: string, text: string) => ({ label, value: text });
const items: TSubjectItems = {
  labels: ["영어", "중국어"],
  names: [
    { column: "과목", name: "미적분", values: [value("영어", "Calculus")] },
    { column: "교과", name: "수학", values: [value("영어", "Mathematics")] },
  ],
};
const subjects = { label: ["교과", "과목"], data: [["수학", "미적분"], ["수학", "대수"]] };

test("내려받은 엑셀을 그대로 올리면 교과목과 값이 같다", () => {
  const sheet = sheetOf(subjects, items);
  expect(sheet.label).toEqual(["교과", "과목", "영어", "중국어", "교과/영어"]);
  expect(sheet.data[0]).toEqual(["수학", "미적분", "Calculus", "", "Mathematics"]);

  const isItem = guessItemColumns(sheet.label, subjects.label, items);
  expect(isItem).toEqual([false, false, true, true, true]);
  const read = importSheet(sheet, isItem, items);
  expect(read.subjects).toEqual(subjects);
  expect(read.labels).toEqual(items.labels);
  const after = { labels: read.labels, names: read.names };
  expect(itemValuesOf(after, "과목")("미적분")).toEqual({ 영어: "Calculus", 중국어: "" });
  expect(itemValuesOf(after, "교과")("수학").영어).toBe("Mathematics");
});

test("모르는 열은 새 항목이 되고, 파일에 없는 항목의 값은 남는다", () => {
  const sheet = { label: ["교과", "과목", "몽골어"], data: [["수학", "미적분", "Анализ"]] };
  const read = importSheet(sheet, guessItemColumns(sheet.label, subjects.label, items), items);
  expect(read.labels).toEqual(["영어", "중국어", "몽골어"]);
  expect(read.names).toEqual([{ column: "과목", name: "미적분", values: [value("영어", "Calculus"), value("몽골어", "Анализ")] }]);
});

test("교과목이 아직 없는 학기는 이미 있는 항목 이름만 항목으로 본다", () => {
  expect(guessItemColumns(["구분", "교과목명", "영어"], [], items)).toEqual([false, false, true]);
  expect(guessItemColumns(["구분", "교과목명", "영어"], [], NO_ITEMS)).toEqual([false, false, false]);
});

test("붙을 칸이 없는 항목 열은 알린다", () => {
  const sheet = { label: ["과목", "교과/영어"], data: [["미적분", "Mathematics"]] };
  expect(importSheet(sheet, [false, true], items).badHead).toBe("교과/영어");
});

test("머리글을 바꾸면 그 칸의 값을 새 머리글에도 적는다", () => {
  expect(namesForNewLabels(items, ["교과", "과목"], ["교과", "교과목명"])).toEqual([{ ...items.names[0], column: "교과목명" }]);
  expect(namesForNewLabels(items, ["교과", "과목"], ["과목"])).toEqual([]);
});
