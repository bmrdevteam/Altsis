import {
  approvalListProjection,
  dbSearchedLongTextIds,
  escapeRegExp,
  longTextMatchCondition,
  matchLongTextRowIds,
} from "../../src/utils/approvalListSearch.js";
import { buildApprovalListPage, parseApprovalListQuery } from "../../src/utils/sheetApprovalList.js";

const FIELDS = [
  { _id: "title", type: "text", label: "제목" },
  { _id: "body", type: "docResponse", label: "기안문" },
  { _id: "memo", type: "textarea", label: "메모" },
  { _id: "files", type: "file", label: "첨부 파일" },
  { _id: "guide", type: "content", label: "안내" },
  { _id: "appr", type: "approval", label: "결재자" },
];
const searchable = FIELDS.filter((f) => f.type !== "content");

describe("dbSearchedLongTextIds", () => {
  test("long text fields that are not list columns", () => {
    expect(dbSearchedLongTextIds(searchable, FIELDS)).toEqual(["body", "memo"]);
  });

  test("a textarea used as the list title stays in JS search", () => {
    const fields = [
      { _id: "memo", type: "textarea", label: "내용" },
      { _id: "body", type: "docResponse", label: "기안문" },
      { _id: "appr", type: "approval" },
    ];
    expect(dbSearchedLongTextIds(fields, fields)).toEqual(["body"]);
  });

  test("only fields the viewer can see", () => {
    const visible = searchable.filter((f) => f._id !== "memo");
    expect(dbSearchedLongTextIds(visible, FIELDS)).toEqual(["body"]);
  });
});

describe("approvalListProjection", () => {
  test("list columns only when not searching", () => {
    const p = approvalListProjection(FIELDS);
    expect(p["data.title"]).toBe(1);
    expect(p["data.appr"]).toBe(1);
    expect(p["data.files"]).toBe(1);
    expect(p["data.body"]).toBeUndefined();
    expect(p._respondentName).toBe(1);
  });

  test("searching leaves out only long text fields", () => {
    expect(approvalListProjection(FIELDS, { searching: true })).toEqual({
      "data.body": 0,
      "data.memo": 0,
    });
  });

  test("searching a form without long text fields reads everything", () => {
    expect(approvalListProjection([{ _id: "t", type: "text" }], { searching: true })).toBeUndefined();
  });
});

describe("longTextMatchCondition", () => {
  test("escapes regex characters and ignores case", () => {
    expect(escapeRegExp("a.b*(c)")).toBe("a\\.b\\*\\(c\\)");
    const cond = longTextMatchCondition(["body"], "  A.B ");
    expect(cond.$or).toEqual([
      { "data.body": { $regex: "A\\.B", $options: "i" } },
      { "data.body.value": { $regex: "A\\.B", $options: "i" } },
    ]);
  });

  test("empty needle or no fields → no lookup", () => {
    expect(longTextMatchCondition(["body"], "  ")).toBeNull();
    expect(longTextMatchCondition([], "예산")).toBeNull();
  });
});

describe("matchLongTextRowIds", () => {
  const base = { form: "f1" };

  test("keyword and long-field filters get their own lookups", async () => {
    const calls = [];
    const findIds = async (query) => {
      calls.push(query);
      return [{ _id: calls.length === 1 ? "r1" : "r2" }];
    };
    const hits = await matchLongTextRowIds(
      findIds,
      base,
      { q: "예산", textFilters: { memo: "회의", title: "짧은 칸은 JS" } },
      ["body", "memo"]
    );
    expect(calls).toHaveLength(2);
    expect(calls[0].$and[0]).toBe(base);
    expect(hits.keyword).toEqual(new Set(["r1"]));
    expect(Object.keys(hits.fields)).toEqual(["memo"]);
    expect(hits.fields.memo).toEqual(new Set(["r2"]));
  });

  test("no search → no DB call", async () => {
    const findIds = jest.fn();
    const hits = await matchLongTextRowIds(findIds, base, { q: "", textFilters: {} }, ["body"]);
    expect(findIds).not.toHaveBeenCalled();
    expect(hits).toEqual({ keyword: null, fields: {} });
  });
});

describe("buildApprovalListPage with DB hits", () => {
  const appr = { version: 2, overallStatus: "pending", currentStep: 0, steps: [{ label: "1차", status: "pending", approver: { userId: "boss" } }] };
  const rows = ["a", "b", "c"].map((id, i) => ({
    _id: id,
    _respondent: `o${id}`,
    _respondentName: `기안자${id}`,
    _submittedAt: new Date(Date.UTC(2026, 11, 1 + i)),
    data: { title: `문서 ${id}`, appr },
  }));
  const page = (query, longTextHits) =>
    buildApprovalListPage(rows, FIELDS, { ...parseApprovalListQuery(query), longTextHits });

  test("keyword matches short fields or long-text hits", () => {
    const res = page({ q: "문서 a" }, { keyword: new Set(["c"]), fields: {} });
    expect(res.rows.map((r) => r._id).sort()).toEqual(["a", "c"]);
    expect(res.stats.rowCount).toBe(2);
    expect(res.stats.totalRowCount).toBe(3);
  });

  test("long-field filter uses the hit set, short filters stay in JS", () => {
    const res = page(
      { textFilters: JSON.stringify({ body: "예산", title: "문서" }) },
      { keyword: null, fields: { body: new Set(["b", "c"]) } }
    );
    expect(res.rows.map((r) => r._id).sort()).toEqual(["b", "c"]);
  });

  test("without hits behaves as before", () => {
    expect(page({ q: "문서 b" }).rows.map((r) => r._id)).toEqual(["b"]);
  });
});
