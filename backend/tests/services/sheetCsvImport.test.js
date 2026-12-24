import { sheetCsvDocs } from "../../src/services/sheetCsvImport.js";

const form = { _id: "f", sheet: "s", board: "b", fields: [{ _id: "q1", label: "이름", type: "shortText" }, { _id: "q2", label: "소감", type: "longText" }] };

test("응답자 아이디로 사용자를 잇고 제출일을 지키며, 못 찾은 아이디를 알린다(#2614)", async () => {
  const find = async (ids) => ids.filter((id) => id === "kim").map((id) => ({ _id: "u1", userId: id, userName: "김하늘" }));
  const { docs, unmatched } = await sheetCsvDocs(form, [
    { data: { 이름: "하늘", 소감: "첫 줄\n둘째 줄" }, respondentId: "kim", submittedAt: "2026-12-20 09:30" },
    { data: { 이름: "별" }, respondentId: "nobody" },
  ], find);
  expect(docs[0]._respondentName).toBe("김하늘");
  expect(docs[0]._submittedAt.toISOString()).toBe("2026-12-20T00:30:00.000Z"); // 시간대를 주지 않으면 서울 09:30
  expect(docs[0].data.q2).toContain("둘째 줄");
  expect(docs[1]._respondent).toBeUndefined();
  expect(unmatched).toEqual(["nobody"]);
});

test("제출일은 학교 시간대의 벽시계로 읽는다(내려받기가 학교 시각으로 적은 글이 같은 순간으로 돌아온다)", async () => {
  const rows = [{ data: { 이름: "하늘" }, submittedAt: "2026-12-20 09:30" }, { data: { 이름: "별" }, submittedAt: "2026-03-08 02:30" }];
  const { docs } = await sheetCsvDocs(form, rows, async () => [], { zone: "America/New_York" });
  expect(docs[0]._submittedAt.toISOString()).toBe("2026-12-20T14:30:00.000Z");
  // 서머타임으로 없는 시각은 다음 유효 시각(03:00 EDT)
  expect(docs[1]._submittedAt.toISOString()).toBe("2026-03-08T07:00:00.000Z");
});
