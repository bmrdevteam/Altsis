import {
  approvalListDataFieldIds,
  buildApprovalListEntry,
  buildApprovalListPage,
  cellSearchText,
  parseApprovalListQuery,
  rowMatchesFieldFilters,
  rowMatchesKeyword,
} from "../../src/utils/sheetApprovalList.js";

const FIELDS = [
  { _id: "title", type: "text", label: "제목" },
  { _id: "body", type: "textarea", label: "기안문" },
  { _id: "files", type: "file", label: "첨부 파일" },
  { _id: "content", type: "content", label: "안내" },
  { _id: "appr", type: "approval", label: "결재자" },
];

const approval = (overallStatus, currentStep, approverIds, actedAt) => ({
  version: 2,
  overallStatus,
  currentStep,
  steps: approverIds.map((userId, i) => ({
    label: `${i + 1}차 승인`,
    status: i < currentStep ? "approved" : overallStatus === "pending" ? "pending" : overallStatus,
    approver: { userId, userName: `이름${userId}` },
    actedAt: i < currentStep ? actedAt : undefined,
  })),
});

const makeRow = (id, overrides = {}) => ({
  _id: id,
  _respondent: `oid-${id}`,
  _respondentId: `user-${id}`,
  _respondentName: `기안자${id}`,
  _submittedAt: new Date(`2026-12-0${id}T01:00:00Z`),
  data: {
    title: `문서 ${id}`,
    body: `본문 ${id} 아주 긴 기안문`,
    files: [{ originalName: `파일${id}.pdf`, key: `k${id}` }],
    appr: approval("pending", 0, ["boss"]),
  },
  ...overrides,
});

describe("approvalListDataFieldIds", () => {
  test("keeps approval, title and file fields; drops body and content", () => {
    expect(approvalListDataFieldIds(FIELDS).sort()).toEqual(["appr", "files", "title"]);
  });

  test("uses first text-like field when there is no 제목 field", () => {
    const fields = [
      { _id: "a", type: "textarea", label: "내용" },
      { _id: "b", type: "approval" },
    ];
    expect(approvalListDataFieldIds(fields).sort()).toEqual(["a", "b"]);
  });

  test("empty fields → empty list", () => {
    expect(approvalListDataFieldIds([])).toEqual([]);
  });
});

describe("buildApprovalListEntry", () => {
  const approvalFields = FIELDS.filter((f) => f.type === "approval");

  test("marks my turn and waiting since previous step", () => {
    const row = makeRow(1, {
      data: { appr: approval("pending", 1, ["a", "boss"], "2026-12-05T00:00:00.000Z") },
    });
    const entry = buildApprovalListEntry(row, approvalFields, { userId: "boss" });
    expect(entry.isMyTurn).toBe(true);
    expect(entry.status).toBe("pending");
    expect(entry.currentStep).toBe(1);
    expect(entry.waitingSince).toBe("2026-12-05T00:00:00.000Z");
  });

  test("detects documents I submitted", () => {
    const entry = buildApprovalListEntry(makeRow(2), approvalFields, {
      userId: "other",
      userOid: "oid-2",
    });
    expect(entry.isMineSubmitted).toBe(true);
    expect(entry.isMyTurn).toBe(false);
  });

  test("no approval field → null", () => {
    expect(buildApprovalListEntry(makeRow(1), [], {})).toBeNull();
  });
});

describe("search", () => {
  test("keyword matches body, file name and respondent", () => {
    const row = makeRow(3);
    expect(rowMatchesKeyword(row, "기안문", FIELDS)).toBe(true);
    expect(rowMatchesKeyword(row, "파일3", FIELDS)).toBe(true);
    expect(rowMatchesKeyword(row, "user-3", FIELDS)).toBe(true);
    expect(rowMatchesKeyword(row, "없는말", FIELDS)).toBe(false);
    expect(rowMatchesKeyword(row, "  ", FIELDS)).toBe(true);
  });

  test("approval text includes Korean status and approver", () => {
    const text = cellSearchText(approval("approved", 1, ["boss"]), { type: "approval" });
    expect(text).toContain("승인");
    expect(text).toContain("이름boss");
  });

  test("field filters: text, respondent and submitted date (KST)", () => {
    const row = makeRow(4, { _submittedAt: new Date("2026-12-03T16:00:00Z") }); // KST 12-04
    expect(rowMatchesFieldFilters(row, { title: "문서 4" }, {}, FIELDS)).toBe(true);
    expect(rowMatchesFieldFilters(row, { title: "문서 9" }, {}, FIELDS)).toBe(false);
    expect(rowMatchesFieldFilters(row, { _respondentName: "기안자4" }, {}, FIELDS)).toBe(true);
    expect(
      rowMatchesFieldFilters(row, {}, { _submittedAt: { from: "2026-12-04", to: "" } }, FIELDS)
    ).toBe(true);
    expect(
      rowMatchesFieldFilters(row, {}, { _submittedAt: { from: "", to: "2026-12-03" } }, FIELDS)
    ).toBe(false);
  });
});

describe("parseApprovalListQuery", () => {
  test("defaults and clamps", () => {
    const q = parseApprovalListQuery({ limit: "9999", skip: "-5", inbox: "bad", sort: "x" });
    expect(q).toMatchObject({ inbox: "all", sort: "submittedDesc", skip: 0, limit: 200, q: "" });
  });

  test("ignores broken JSON filters and invalid dates", () => {
    const q = parseApprovalListQuery({
      textFilters: "{not json",
      dateFilters: JSON.stringify({ _submittedAt: { from: "2026-1-1", to: "2026-12-31" } }),
    });
    expect(q.textFilters).toEqual({});
    expect(q.dateFilters).toEqual({ _submittedAt: { from: "", to: "2026-12-31" } });
  });
});

describe("buildApprovalListPage", () => {
  const rows = [
    makeRow(5),
    makeRow(4, { data: { title: "문서 4", appr: approval("approved", 1, ["boss"]) } }),
    makeRow(3, { data: { title: "문서 3", appr: approval("rejected", 0, ["boss"]) } }),
    makeRow(2),
    makeRow(1, { _respondent: "oid-5" }),
  ];
  const base = parseApprovalListQuery({});

  test("counts all chips and pages the selected inbox", () => {
    const page = buildApprovalListPage(rows, FIELDS, {
      ...base,
      inbox: "mine",
      limit: 2,
      userId: "boss",
    });
    expect(page.counts).toEqual({
      mine: 3,
      pending: 3,
      approved: 1,
      rejected: 1,
      mineSubmitted: 0,
      all: 5,
    });
    expect(page.total).toBe(3);
    expect(page.rows.map((r) => r._id)).toEqual([5, 2]);
    expect(page.stats).toEqual({
      rowCount: 5,
      respondentCount: 4,
      totalRowCount: 5,
      totalRespondentCount: 4,
    });
  });

  test("list rows carry only list fields (no body)", () => {
    const page = buildApprovalListPage(rows, FIELDS, { ...base, userId: "boss" });
    expect(Object.keys(page.rows[0].data).sort()).toEqual(["appr", "files", "title"]);
  });

  test("keyword narrows counts and stats", () => {
    const page = buildApprovalListPage(rows, FIELDS, { ...base, q: "문서 4", userId: "boss" });
    expect(page.counts.all).toBe(1);
    expect(page.stats.rowCount).toBe(1);
    expect(page.stats.totalRowCount).toBe(5);
  });

  test("skip beyond end → empty page", () => {
    const page = buildApprovalListPage(rows, FIELDS, { ...base, skip: 10, userId: "boss" });
    expect(page.rows).toEqual([]);
    expect(page.total).toBe(5);
  });
});
