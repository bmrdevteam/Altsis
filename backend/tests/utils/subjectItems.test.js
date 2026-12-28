/** 교과목 항목(utils/subjectItems.js): 바꿀 것만 입히기, 입력 확인, 문서의 칸. */
import {
  applySubjectItems,
  subjectItemBases,
  subjectItemCells,
  subjectItemsInputError,
} from "../../src/utils/subjectItems.js";

const value = (label, text) => ({ label, value: text });
const stored = {
  rev: 3,
  labels: ["영어", "중국어"],
  names: [
    { column: "과목", name: "미적분", values: [value("영어", "Calculus"), value("중국어", "微积分")] },
    { column: "교과", name: "수학", values: [value("영어", "Mathematics")] },
  ],
};

describe("applySubjectItems", () => {
  test("처음 저장: 이름을 다듬고, 모르는 항목과 빈 값은 담지 않는다", () => {
    const next = applySubjectItems(undefined, {
      labels: [" 영어 "],
      names: [
        { column: "과목", name: "문학", values: [value("영어", " Literature "), value("없는 항목", "x")] },
        { column: "과목", name: "대수", values: [value("영어", "")] },
      ],
    });
    expect(next).toEqual({ labels: ["영어"], names: [{ column: "과목", name: "문학", values: [value("영어", "Literature")] }] });
  });

  test("보내지 않은 교과목의 값은 그대로다", () => {
    const next = applySubjectItems(stored, { names: [{ column: "교과", name: "수학", values: [value("영어", "Math")] }] });
    expect(next.names).toEqual([stored.names[0], { column: "교과", name: "수학", values: [value("영어", "Math")] }]);
  });

  test("항목을 빼면 값까지 지우고, 이름을 바꾸면 값을 옮긴다", () => {
    expect(applySubjectItems(stored, { labels: ["중국어"] })).toEqual({
      labels: ["중국어"],
      names: [{ column: "과목", name: "미적분", values: [value("중국어", "微积分")] }],
    });
    const renamed = applySubjectItems(stored, { rename: { from: "영어", to: "English" } });
    expect(renamed.labels).toEqual(["English", "중국어"]);
    expect(renamed.names[1].values).toEqual([value("English", "Mathematics")]);
  });

  test("없는 항목이나 이미 있는 이름으로는 바꾸지 않는다", () => {
    expect(applySubjectItems(stored, { rename: { from: "일본어", to: "x" } })).toEqual({ error: "rename" });
    expect(applySubjectItems(stored, { rename: { from: "영어", to: "중국어" } })).toEqual({ error: "rename" });
  });
});

test("입력 확인: 겹치거나 「/」가 든 항목 이름, 이름 없는 교과목, 너무 긴 값은 받지 않는다", () => {
  expect(subjectItemsInputError({})).toBe("labels");
  expect(subjectItemsInputError({ labels: ["영어", "영어 "] })).toBe("labels");
  expect(subjectItemsInputError({ labels: ["1학기/영어"] })).toBe("labels");
  expect(subjectItemsInputError({ rename: { from: "영어" } })).toBe("rename");
  expect(subjectItemsInputError({ names: [{ column: "과목", name: " " }] })).toBe("names");
  expect(subjectItemsInputError({ names: [{ column: "과목", name: "문학", values: [value("영어", "x".repeat(201))] }] })).toBe("names");
  expect(subjectItemsInputError({ labels: [] })).toBeNull();
});

test("문서의 칸: 값이 없는 항목은 빈 글자이고, 원래 이름의 칸을 알린다", () => {
  const cells = subjectItemCells(stored);
  expect(cells("과목", "미적분")).toEqual({ "과목/영어": "Calculus", "과목/중국어": "微积分" });
  expect(cells("과목", "수학")).toEqual({ "과목/영어": "", "과목/중국어": "" });
  expect(subjectItemCells(undefined)("과목", "미적분")).toEqual({});
  expect(subjectItemBases(stored, ["교과", "과목", "과목"])).toEqual({
    "교과/영어": "교과",
    "교과/중국어": "교과",
    "과목/영어": "과목",
    "과목/중국어": "과목",
  });
});
