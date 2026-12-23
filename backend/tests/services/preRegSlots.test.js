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

// #2684: 고쳐 내면 자리 줄 값만 바뀌어 같은 자리가 둘이 되고, 취소하면 자리 줄째 지워졌다.
describe("사전 등록 자리 옮기기·취소", () => {
  const form = { _id: "f1", fields: [{ _id: "date", type: "select", duplicateCheck: { enabled: true, mode: "preRegistration" } }, { _id: "period", type: "select", duplicateCheck: { enabled: true, mode: "preRegistration" } }, { _id: "memo", type: "text" }] };
  const respondentFields = form.fields;
  const existing = { _id: "mine", form: "f1", _respondent: "u1", _respondentId: "kim", _respondentName: "김", _submittedAt: new Date("2026-12-23") };
  const fakeRows = (slot) => {
    const calls = { find: [], release: [] };
    return {
      calls,
      findOneAndUpdate: async (filter, update) => (calls.find.push([filter, update]), slot),
      updateMany: async (filter) => calls.release.push(filter),
    };
  };

  test("빈 자리가 있으면 응답을 옮기고 옛 자리는 비운다", async () => {
    const { preRegResubmit } = await import("../../src/services/preRegSlots.js");
    const Rows = fakeRows({ _id: "slot2" });
    const out = await preRegResubmit({ Rows, form, existing, previousData: { date: "30", period: "1교시", memo: "a" }, nextData: { date: "30", period: "2교시", memo: "b" }, respondentFields });
    expect(out).toMatchObject({ moved: true, row: { _id: "slot2" } });
    expect(Rows.calls.find[0][0]).toMatchObject({ _respondent: null, "data.date": "30", "data.period": "2교시", _id: { $ne: "mine" } });
    expect(Rows.calls.find[0][1].$set).toMatchObject({ _respondent: "u1", "data.memo": "b" });
    expect(Rows.calls.find[0][1].$set["data.period"]).toBeUndefined();
    expect(Rows.calls.release[0]).toEqual({ _id: { $in: ["mine"] } });
  });

  test("빈 자리가 없으면 거절하고 옛 자리는 그대로, 자리 값이 같으면 손대지 않음", async () => {
    const { preRegResubmit } = await import("../../src/services/preRegSlots.js");
    const Rows = fakeRows(null);
    expect(await preRegResubmit({ Rows, form, existing, previousData: { date: "30", period: "1교시" }, nextData: { date: "30", period: "2교시" }, respondentFields })).toEqual({ moved: false, error: "TAKEN" });
    expect(Rows.calls.release).toEqual([]);
    expect(await preRegResubmit({ Rows, form, existing, previousData: { date: "30", period: "1교시", memo: "a" }, nextData: { date: "30", period: "1교시", memo: "b" }, respondentFields })).toEqual({ moved: false });
    expect(await preRegResubmit({ Rows, form: { fields: [{ _id: "x", duplicateCheck: { enabled: true, mode: "free" } }] }, existing, previousData: {}, nextData: { x: 1 }, respondentFields })).toBeNull();
  });

  test("응답자가 지우면 자리를 빈 자리로 되돌린다", async () => {
    const { cancelPreRegSlot } = await import("../../src/services/preRegSlots.js");
    const Rows = fakeRows(null);
    expect(await cancelPreRegSlot({ Rows, form, row: existing, respondentFields })).toBe(true);
    expect(Rows.calls.release[0]).toEqual({ _id: { $in: ["mine"] } });
    expect(await cancelPreRegSlot({ Rows, form, row: { _id: "empty" }, respondentFields })).toBe(false);
  });
});
