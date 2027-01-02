jest.mock("../../src/models/index.js", () => ({
  Registration: () => ({}),
  User: () => ({}),
}));

import {
  claimDupKeys,
  claimMovedDupKeys,
  dupKeyRowQuery,
  releaseCounterKeys,
  respondentDupKey,
  rowCounterKeys,
} from "../../src/services/dupCounters.js";

// 메모리 카운터·행 (form+key 유일 색인 흉내)
const matchCount = (count, cond) => {
  if (cond && typeof cond === "object") {
    if ("$lt" in cond && !(count < cond.$lt)) return false;
    if ("$gt" in cond && !(count > cond.$gt)) return false;
    return true;
  }
  return cond === undefined || count === cond;
};

function fakeModels(rows = []) {
  const counters = new Map();
  const dupError = () => Object.assign(new Error("dup"), { code: 11000 });
  const Counter = {
    counters,
    async findOneAndUpdate(filter, update, options = {}) {
      const doc = counters.get(filter.key);
      if (doc && matchCount(doc.count, filter.count)) {
        doc.count += update.$inc.count;
        return doc;
      }
      if (!options.upsert) return null;
      if (doc) throw dupError();
      const created = { key: filter.key, count: update.$inc.count };
      counters.set(filter.key, created);
      return created;
    },
    async updateOne(filter, update, options = {}) {
      const doc = counters.get(filter.key);
      if (doc && matchCount(doc.count, filter.count)) {
        doc.count = update.$set.count;
        return;
      }
      if (!options.upsert) return;
      if (doc) throw dupError();
      counters.set(filter.key, { key: filter.key, count: update.$set.count });
    },
  };
  const matches = (row, query) =>
    Object.entries(query).every(([path, want]) => {
      if (path === "form") return true;
      if (path === "isActive") return row.isActive !== false;
      if (path === "isDraft") return !row.isDraft;
      if (path === "_seatFreed") return row._seatFreed !== true;
      if (path === "_respondent") return row._respondent === want;
      if (path === "_id") return row._id !== want.$ne;
      const value = row.data[path.slice("data.".length)];
      return Array.isArray(value) ? value.includes(want) : value === want;
    });
  const Row = {
    async countDocuments(query) {
      return rows.filter((row) => matches(row, query)).length;
    },
  };
  return { Counter, Row };
}

const key = (value) => JSON.stringify({ course: value });
const form = {
  _id: "form1",
  fields: [
    {
      _id: "course",
      type: "select",
      duplicateCheck: { enabled: true, mode: "free", allowedCount: 2 },
    },
  ],
};

describe("dupKeyRowQuery", () => {
  test("조합 키를 제출본 조건으로 바꾼다", () => {
    expect(
      dupKeyRowQuery("form1", key("미술"), { respondentId: "u1", excludeRowId: "r9" })
    ).toEqual({
      form: "form1",
      isActive: true,
      isDraft: { $ne: true },
      _seatFreed: { $ne: true },
      "data.course": "미술",
      _respondent: "u1",
      _id: { $ne: "r9" },
    });
  });
});

describe("claimDupKeys", () => {
  test("같은 응답자는 같은 조합을 두 번 잡지 못한다 (허용 수가 남아 있어도)", async () => {
    const models = fakeModels();
    const first = await claimDupKeys(models, "form1", [key("미술")], 2, { respondentId: "u1" });
    expect(first.ok).toBe(true);
    const again = await claimDupKeys(models, "form1", [key("미술")], 2, { respondentId: "u1" });
    expect(again).toEqual({ ok: false, claimed: [], failedKey: key("미술"), mine: true });
    // 놓친 조합 카운터는 되돌린다
    expect(models.Counter.counters.get(key("미술")).count).toBe(1);
    const other = await claimDupKeys(models, "form1", [key("미술")], 2, { respondentId: "u2" });
    expect(other.ok).toBe(true);
  });

  test("카운터가 실제 제출본보다 작으면 실제 수로 올린 뒤 막는다", async () => {
    // 검사를 켜기 전에 들어온 응답 2개: 카운터는 없음
    const models = fakeModels([
      { _id: "r1", _respondent: "a", data: { course: "미술" } },
      { _id: "r2", _respondent: "b", data: { course: "미술" } },
    ]);
    const result = await claimDupKeys(models, "form1", [key("미술")], 2, { respondentId: "c" });
    expect(result.ok).toBe(false);
    expect(result.mine).toBe(false);
    expect(models.Counter.counters.get(key("미술")).count).toBe(2);
  });

  test("가져오기 등으로 이미 같은 조합을 가진 응답자도 막는다", async () => {
    const models = fakeModels([{ _id: "r1", _respondent: "a", data: { course: "미술" } }]);
    const result = await claimDupKeys(models, "form1", [key("미술")], 5, { respondentId: "a" });
    expect(result.mine).toBe(true);
  });

  test("초안·삭제된 응답은 세지 않는다", async () => {
    const models = fakeModels([
      { _id: "r1", _respondent: "a", isDraft: true, data: { course: "미술" } },
      { _id: "r2", _respondent: "b", isActive: false, data: { course: "미술" } },
    ]);
    const result = await claimDupKeys(models, "form1", [key("미술")], 1, { respondentId: "c" });
    expect(result.ok).toBe(true);
  });

  test("여러 키 중 하나가 막히면 앞서 잡은 키를 모두 놓는다", async () => {
    const models = fakeModels([{ _id: "r1", _respondent: "a", data: { course: "체육" } }]);
    const result = await claimDupKeys(models, "form1", [key("미술"), key("체육")], 1, {
      respondentId: "c",
    });
    expect(result.ok).toBe(false);
    expect(models.Counter.counters.get(key("미술")).count).toBe(0);
  });
});

describe("놓기", () => {
  test("rowCounterKeys는 응답자 키를 한 번씩 더한다", () => {
    expect(rowCounterKeys([key("미술"), key("미술")], "u1")).toEqual([
      key("미술"),
      key("미술"),
      respondentDupKey(key("미술"), "u1"),
    ]);
    expect(rowCounterKeys([key("미술")], null)).toEqual([key("미술")]);
  });

  test("삭제하면 같은 응답자가 다시 신청할 수 있다", async () => {
    const models = fakeModels();
    const first = await claimDupKeys(models, "form1", [key("미술")], 1, { respondentId: "u1" });
    await releaseCounterKeys(models, "form1", rowCounterKeys([key("미술")], "u1"));
    const again = await claimDupKeys(models, "form1", [key("미술")], 1, { respondentId: "u1" });
    expect(first.ok && again.ok).toBe(true);
  });
});

describe("claimMovedDupKeys", () => {
  test("다른 조합으로 바꾸면 새 조합을 잡고 이전 조합(응답자 키 포함)을 놓을 목록을 준다", async () => {
    const models = fakeModels([{ _id: "r1", _respondent: "u1", data: { course: "미술" } }]);
    const moved = await claimMovedDupKeys(
      models,
      form,
      { course: "미술" },
      { course: "체육" },
      { respondentId: "u1", rowId: "r1" }
    );
    expect(moved.ok).toBe(true);
    expect(moved.claimed).toEqual([key("체육"), respondentDupKey(key("체육"), "u1")]);
    expect(moved.release).toEqual([key("미술"), respondentDupKey(key("미술"), "u1")]);
  });

  test("이미 같은 조합을 가진 다른 응답이 있으면 막힌다", async () => {
    const models = fakeModels([
      { _id: "r1", _respondent: "u1", data: { course: "미술" } },
      { _id: "r2", _respondent: "u1", data: { course: "체육" } },
    ]);
    const moved = await claimMovedDupKeys(
      models,
      form,
      { course: "미술" },
      { course: "체육" },
      { respondentId: "u1", rowId: "r1" }
    );
    expect(moved.ok).toBe(false);
    expect(moved.mine).toBe(true);
  });

  test("조합이 그대로면 아무것도 잡지 않는다", async () => {
    const models = fakeModels();
    const moved = await claimMovedDupKeys(models, form, { course: "미술" }, { course: "미술" }, {
      respondentId: "u1",
      rowId: "r1",
    });
    expect(moved).toEqual({ ok: true, claimed: [], release: [] });
  });
});
