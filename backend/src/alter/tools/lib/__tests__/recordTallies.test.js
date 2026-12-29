const docs = [
  { data: { "상담 기록": [{ 날짜: "", 내용: "" }, { 날짜: "12-17", 내용: "진로" }], 종합의견: { 의견: "" } } },
  { data: { "상담 기록": [{ 날짜: "", 내용: "" }], 종합의견: { 의견: "성실함" } } },
  { data: {} },
];
import { recordsLine } from "../recordTallies.js";

describe("recordsLine(#1488)", () => {
  test("값이 빈 기록은 세지 않고, 여러 줄 항목은 줄 수도 센다", async () => {
    const line = await recordsLine({ academyId: "a", deps: { loadArchiveDocs: async () => docs } }, "s", [
      { label: "상담 기록", dataType: "array" },
      { label: "종합의견", dataType: "object" },
      { label: "봉사활동실적", dataType: "array" },
    ]);
    expect(line).toContain("「상담 기록」 학생 1명, 1줄");
    expect(line).toContain("「종합의견」 학생 1명");
    expect(line).toContain("「봉사활동실적」 없음");
  });
});
