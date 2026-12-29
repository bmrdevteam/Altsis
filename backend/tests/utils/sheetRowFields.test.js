import { sheetRowFieldsProjection } from "../../src/utils/sheetRowFields.js";

const fields = [
  { _id: "title", type: "input" },
  { _id: "body", type: "docResponse" },
  { _id: "appr", type: "approval" },
];

describe("sheetRowFieldsProjection", () => {
  test("fields가 없으면 전체를 받는다", () => {
    expect(sheetRowFieldsProjection(fields, undefined)).toBeUndefined();
  });

  test("고른 칸만 남기고 나머지 양식 칸 값은 뺀다", () => {
    expect(sheetRowFieldsProjection(fields, "title,appr")).toEqual({
      "data.body": 0,
    });
  });

  test("모든 칸을 고르면 투영이 없다", () => {
    expect(sheetRowFieldsProjection(fields, "title,body,appr")).toBeUndefined();
  });

  test("빈 값이면 양식 칸 값을 모두 뺀다 (행 정보·_quiz_score는 남는다)", () => {
    expect(sheetRowFieldsProjection(fields, "")).toEqual({
      "data.title": 0,
      "data.body": 0,
      "data.appr": 0,
    });
  });

  test("공백·빈 항목은 무시한다", () => {
    expect(sheetRowFieldsProjection(fields, " title , ,appr")).toEqual({
      "data.body": 0,
    });
  });

  test("배열 등 문자열이 아니면 전체를 받는다", () => {
    expect(sheetRowFieldsProjection(fields, ["title"])).toBeUndefined();
  });
});
