import {
  anyPendingApprovalCondition,
  approverTodoProjection,
  pendingApprovalCondition,
} from "../../src/utils/approvalPendingQuery.js";
import { normalizeApprovalValue } from "../../src/utils/approvalLine.js";

/** 이 파일의 조건에 쓰는 만큼만 흉내 낸 MongoDB 판정 ($or, 같음, $in의 null = 없음) */
const getPath = (doc, path) => path.split(".").reduce((v, k) => (v == null ? undefined : v[k]), doc);
const matches = (doc, cond) =>
  Object.entries(cond).every(([key, expected]) => {
    if (key === "$or") return expected.some((c) => matches(doc, c));
    const value = getPath(doc, key);
    if (expected && typeof expected === "object" && "$in" in expected) {
      return expected.$in.some((x) => (x === null ? value == null : value === x));
    }
    return value === expected;
  });

const SAMPLES = [
  { version: 2, overallStatus: "pending", status: "pending" },
  { version: 2, overallStatus: "approved", status: "approved" },
  { version: 2, overallStatus: "rejected", status: "rejected" },
  { version: 2, status: "pending" },
  { version: 2, status: "approved" },
  { version: 2 },
  { version: 2, overallStatus: "", status: "rejected" },
  { status: "pending" },
  { status: "approved" },
  { approver: { userId: "boss" } },
];

describe("pendingApprovalCondition", () => {
  test.each(SAMPLES)("agrees with normalizeApprovalValue for %j", (value) => {
    const doc = { data: { appr: { ...value, steps: value.version === 2 ? [] : undefined } } };
    const expected = normalizeApprovalValue(doc.data.appr, { _id: "appr" })?.overallStatus === "pending";
    expect(matches(doc, pendingApprovalCondition("appr"))).toBe(expected);
  });

  test("any of several approval fields", () => {
    const cond = anyPendingApprovalCondition(["a1", "a2"]);
    expect(matches({ data: { a1: { overallStatus: "approved" }, a2: { overallStatus: "pending" } } }, cond)).toBe(true);
    expect(matches({ data: { a1: { overallStatus: "approved" }, a2: { overallStatus: "rejected" } } }, cond)).toBe(false);
  });
});

test("approverTodoProjection keeps only what the to-do list reads", () => {
  expect(approverTodoProjection(["a1"])).toEqual({
    form: 1,
    _respondentName: 1,
    _respondentClass: 1,
    _respondentId: 1,
    _submittedAt: 1,
    createdAt: 1,
    "data.a1": 1,
  });
});
