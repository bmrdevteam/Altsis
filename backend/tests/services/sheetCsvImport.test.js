import { sheetCsvDocs } from "../../src/services/sheetCsvImport.js";

const form = { _id: "f", sheet: "s", board: "b", fields: [{ _id: "q1", label: "이름", type: "shortText" }, { _id: "q2", label: "소감", type: "longText" }] };

test("응답자 아이디로 사용자를 잇고 제출일을 지키며, 못 찾은 아이디를 알린다(#2614)", async () => {
  const find = async (ids) => ids.filter((id) => id === "kim").map((id) => ({ _id: "u1", userId: id, userName: "김하늘" }));
  const { docs, unmatched } = await sheetCsvDocs(form, [
    { data: { 이름: "하늘", 소감: "첫 줄\n둘째 줄" }, respondentId: "kim", submittedAt: "2026-12-20 09:30" },
    { data: { 이름: "별" }, respondentId: "nobody" },
  ], find);
  expect(docs[0]._respondentName).toBe("김하늘");
  expect(docs[0]._submittedAt.getFullYear()).toBe(2026);
  expect(docs[0]._submittedAt.getDate()).toBe(20);
  expect(docs[0].data.q2).toContain("둘째 줄");
  expect(docs[1]._respondent).toBeUndefined();
  expect(unmatched).toEqual(["nobody"]);
});
