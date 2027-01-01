import { keepSlotOpen, preRegResubmit, releaseSlots, responseRowFilter, slotPickOf } from "../../src/services/preRegSlots.js";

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

const dup = (_id, mode = "preRegistration") => ({ _id, type: "select", permission: "respondent", duplicateCheck: { enabled: true, mode } });
const form = { _id: "f1", fields: [dup("date"), dup("period"), { _id: "memo", type: "text", permission: "respondent" }, { _id: "room", type: "text", permission: "owner" }, { _id: "note", type: "text", permission: "owner" }] };
const mine = () => ({ _id: "mine", sheet: "s1", form: "f1", board: "b1", _respondent: "u1", data: { date: "30", period: "1교시", memo: "a", room: "101호", note: "잘함", _quiz_score: 5 } });

/** 줄 목록을 들고 실제로 고치는 가짜 모델 */
const rowsOf = (list) => {
  const read = (row, key) => (key.startsWith("data.") ? row.data[key.slice(5)] : row[key]);
  const hit = (row, filter) => Object.entries(filter).every(([key, want]) => (want?.$ne !== undefined ? read(row, key) !== want.$ne : key === "isActive" ? true : (read(row, key) ?? null) === want));
  const put = (row, set) => { for (const [key, value] of Object.entries(set)) if (key.startsWith("data.")) row.data[key.slice(5)] = value; else row[key] = value; };
  return {
    list,
    findOneAndUpdate: async (filter, { $set }) => {
      const row = list.find((one) => hit(one, filter));
      if (!row) return null;
      const was = { ...row, data: { ...row.data } };
      put(row, $set);
      return was;
    },
    updateOne: async (filter, { $set }) => {
      const row = list.find((one) => hit(one, filter));
      if (row) put(row, $set);
      return { modifiedCount: row ? 1 : 0 };
    },
    create: async (doc) => (list.push(doc), doc),
    findOneAndDelete: async (filter) => {
      const at = list.findIndex((one) => hit(one, filter));
      return at < 0 ? null : list.splice(at, 1)[0];
    },
    deleteOne: async (filter) => void list.splice(list.findIndex((one) => hit(one, filter)), 1),
  };
};
const empty = (period) => ({ _id: "slot2", form: "f1", _respondent: null, data: { date: "30", period, room: "202호" } });

// #2684: 고쳐 내면 같은 자리가 둘이 되고, 취소하면 자리가 없어졌다.
describe("사전 등록 자리 옮기기", () => {
  test("응답 줄은 그대로 두고 빈 줄이 옛 자리를 받는다. 자리에 적힌 장소도 따라간다", async () => {
    const existing = mine();
    const Rows = rowsOf([empty("2교시")]);
    const out = await preRegResubmit({ Rows, form, existing, previousData: existing.data, nextData: { ...existing.data, period: "2교시" } });
    expect(out.error).toBeUndefined();
    expect(out.slotInfo).toEqual({ room: "202호" }); // 학생에 대한 메모(note)는 응답에 남는다
    expect(Rows.list[0]).toMatchObject({ _respondent: null, data: { date: "30", period: "1교시", room: "101호" } });
    await out.undo();
    expect(Rows.list[0].data).toEqual({ date: "30", period: "2교시", room: "202호" });
  });

  test("빈 자리가 없으면 거절, 자리 값이 같거나 자유 방식이면 손대지 않는다", async () => {
    const existing = mine();
    const Rows = rowsOf([{ ...empty("2교시"), _respondent: "u2" }]);
    const ask = (nextData, of = form) => preRegResubmit({ Rows, form: of, existing, previousData: existing.data, nextData });
    expect(await ask({ ...existing.data, period: "2교시" })).toEqual({ error: "TAKEN" });
    expect(await ask({ ...existing.data, date: ["30", "31"] })).toEqual({ error: "MULTI" });
    expect(await ask({ ...existing.data, memo: "b" })).toBeNull();
    expect(await ask({ period: "2교시" }, { fields: [dup("period", "free")] })).toBeNull();
  });
});

describe("예약을 지울 때", () => {
  const respondentFields = form.fields.filter((f) => f.permission === "respondent");
  test("자리 값과 관리자 칸만 든 새 빈 줄을 남기고, 응답과 점수는 옮기지 않는다", async () => {
    const Rows = rowsOf([]);
    await keepSlotOpen({ Rows, form, row: mine(), respondentFields });
    expect(Rows.list).toHaveLength(1);
    expect(Rows.list[0]).toMatchObject({ form: "f1", _respondent: null, _submittedAt: null });
    expect(Rows.list[0]._id).toBeUndefined();
    expect(Rows.list[0].data).toEqual({ date: "30", period: "1교시", room: "101호", note: "잘함" });
  });
  test("이미 빈 자리, 예약 값이 없는 줄, 초안, 자유 방식이면 남기지 않는다", async () => {
    const Rows = rowsOf([]);
    for (const row of [empty("1교시"), { ...mine(), data: {} }, { ...mine(), isDraft: true }]) expect(await keepSlotOpen({ Rows, form, row, respondentFields })).toBeNull();
    expect(await keepSlotOpen({ Rows, form: { fields: [dup("date", "free")] }, row: mine(), respondentFields })).toBeNull();
    expect(Rows.list).toEqual([]);
  });
});

test("빈 자리는 응답으로 세지 않는다. 다른 활동의 응답자 없는 줄은 그대로 센다(#2624)", () => {
  expect(responseRowFilter(form)).toMatchObject({ isActive: true, _respondent: { $ne: null } });
  expect(responseRowFilter({ fields: [dup("date", "free")] })._respondent).toBeUndefined();
});

describe("예약 칸을 비운 응답", () => {
  const named = { ...form, fields: form.fields.map((f) => ({ ...f, label: { date: "날짜", period: "교시" }[f._id] || f._id })) };
  const blankRow = () => ({ ...mine(), data: { memo: "a", date: null, period: "" } });

  test("모두 비우면 자리를 잡지 않고, 일부만 비우면 비운 칸을 말한다", () => {
    const pick = (data, of = named) => slotPickOf(of, (id) => data[id]);
    expect(pick({ date: [""] })).toEqual({ none: true, missing: [] });
    expect(pick({ date: "30" })).toEqual({ none: false, missing: ["교시"] });
    expect(pick({ date: "30", period: "1교시" })).toEqual({ none: false, missing: [] });
    expect(pick({}, { fields: [dup("date", "free")] })).toBeNull();
  });

  test("나중에 자리를 고르면 그 빈 줄이 없어지고, 되돌리면 다시 생긴다", async () => {
    const existing = blankRow();
    const Rows = rowsOf([empty("2교시")]);
    const out = await preRegResubmit({ Rows, form: named, existing, previousData: existing.data, nextData: { memo: "a", date: "30", period: "2교시" } });
    expect(out.slotInfo).toEqual({ room: "202호" });
    expect(Rows.list).toEqual([]);
    await out.undo();
    expect(Rows.list).toEqual([empty("2교시")]);
  });

  test("잡은 자리를 비우면 그 자리의 빈 줄이 생기고, 되돌리면 없어진다", async () => {
    const existing = mine();
    const Rows = rowsOf([]);
    const out = await preRegResubmit({ Rows, form: named, existing, previousData: existing.data, nextData: { memo: "a", date: null, period: null } });
    expect(Rows.list).toMatchObject([{ _respondent: null, data: { date: "30", period: "1교시" } }]);
    await out.undo();
    expect(Rows.list).toEqual([]);
  });

  test("일부만 비워 고치면 거절하고, 비운 채로 고치면 손대지 않는다", async () => {
    const existing = mine();
    const Rows = rowsOf([empty("2교시")]);
    expect(await preRegResubmit({ Rows, form: named, existing, previousData: existing.data, nextData: { date: "30", period: "" } })).toEqual({ error: "PART", params: { fields: "교시" } });
    const still = blankRow();
    expect(await preRegResubmit({ Rows, form: named, existing: still, previousData: still.data, nextData: { date: "", period: null } })).toBeNull();
    expect(Rows.list).toEqual([empty("2교시")]);
  });
});
