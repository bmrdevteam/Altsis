import { releaseSlots } from "../../src/services/preRegSlots.js";

// #2662: 복수 날짜 예약이 뒤 날짜에서 거절돼도 앞 날짜 자리가 잡힌 채 남았다.
test("거절할 때 잡은 자리를 비운 자리로 되돌린다(예약 칸은 그대로)", async () => {
  const calls = [];
  const Rows = { updateMany: async (filter, update) => calls.push([filter, update]) };
  const fields = [{ _id: "date", duplicateCheck: { enabled: true } }, { _id: "memo" }];
  expect(await releaseSlots(Rows, [{ _id: "s1" }], fields)).toBe(1);
  expect(calls[0][0]).toEqual({ _id: { $in: ["s1"] } });
  expect(calls[0][1].$set).toMatchObject({ _respondent: null, _respondentId: null, _respondentName: null, _submittedAt: null });
  expect(calls[0][1].$unset).toEqual({ "data.memo": "" });
  expect(await releaseSlots(Rows, [], fields)).toBe(0);
});
