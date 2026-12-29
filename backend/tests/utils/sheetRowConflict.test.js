import { ROW_CONFLICT, findRowConflict } from "../../src/utils/sheetRowConflict.js";
import { validateDocResponseField } from "../../src/utils/docResponseField.js";

describe("양식 응답 동시 수정 감지", () => {
  const row = { _updatedAt: new Date("2026-12-18T01:00:00.000Z") };

  test("baseUpdatedAt을 보내지 않으면 예전처럼 저장한다", () => {
    expect(findRowConflict(row, { data: {} })).toBeNull();
    expect(findRowConflict(null, { baseUpdatedAt: null })).toBeNull();
  });

  test("불러온 뒤 바뀌지 않았으면 통과한다", () => {
    expect(
      findRowConflict(row, { baseUpdatedAt: "2026-12-18T01:00:00.000Z" })
    ).toBeNull();
    expect(findRowConflict({}, { baseUpdatedAt: null })).toBeNull();
  });

  test("그사이 다른 저장이 있었으면 충돌로 알린다", () => {
    expect(
      findRowConflict(row, { baseUpdatedAt: "2026-12-18T00:59:00.000Z" })
    ).toEqual({ message: ROW_CONFLICT, updatedAt: row._updatedAt });
    expect(findRowConflict(row, { baseUpdatedAt: null })).not.toBeNull();
  });

  test("덮어쓰기를 고르면 저장한다", () => {
    expect(
      findRowConflict(row, { baseUpdatedAt: "2026-12-18T00:59:00.000Z", force: true })
    ).toBeNull();
  });
});

describe("응답 문서 검사", () => {
  test("필수인데 비었거나 템플릿 그대로면 거부한다", () => {
    const field = { required: true, content: "틀", label: "사유" };
    expect(validateDocResponseField(field, "")?.message).toContain("필수 항목");
    expect(validateDocResponseField(field, " 틀 ")?.message).toContain("템플릿");
    expect(validateDocResponseField(field, "고친 글")).toBeNull();
    expect(validateDocResponseField({ content: "틀" }, "틀")).toBeNull();
  });
});
