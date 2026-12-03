import {
  droppedFieldIssue,
  findPreviewCollection,
  missingCollectionIssue,
  previewRecordData,
  PreviewRecordError,
} from "./previewRecords";

const entries = [{
  name: "entries",
  fields: [
    { key: "title", type: "string", required: true },
    { key: "note", type: "string" },
  ],
}];

describe("미리보기 기록 검증", () => {
  test("없는 기록 칸은 거절하고, 없는 필드는 빼서 알려 준다", () => {
    expect(findPreviewCollection(entries, "notes")).toBeNull();
    expect(missingCollectionIssue("notes").code).toBe("NOT_FOUND");
    expect(missingCollectionIssue("notes").message).toContain("notes");

    const saved = previewRecordData(entries[0].fields, { title: "어린 왕자", memo: "숨은 칸" });
    expect(saved.data).toEqual({ title: "어린 왕자" });
    expect(saved.dropped).toEqual(["memo"]);
    expect(droppedFieldIssue(saved.dropped)?.message).toContain("memo");
    expect(droppedFieldIssue(saved.dropped)?.message).toContain("저장되지 않습니다");
  });

  test("필수 값과 타입이 서버와 같이 거절된다", () => {
    expect(() => previewRecordData(entries[0].fields, { note: "만" })).toThrow(PreviewRecordError);
    try {
      previewRecordData(entries[0].fields, { title: 1 });
    } catch (error) {
      expect((error as PreviewRecordError).code).toBe("VALIDATION");
    }
    const partial = previewRecordData(entries[0].fields, { note: "추가" }, true);
    expect(partial.data).toEqual({ note: "추가" });
  });
});