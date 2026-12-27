import {
  docText,
  examplesSection,
  exampleText,
  loadOwnResponseExamples,
  pickExampleRows,
} from "../../src/services/formResponseExamples.js";

// 2026-12-22: 기안 초안이 그 선생님이 전에 낸 기안의 말투·형식을 따르게 한다(내 응답만).
const FORM = {
  _id: "f1",
  school: "s1",
  title: "휴가 기안",
  fields: [
    { _id: "doc", label: "기안문", type: "docResponse" },
    { _id: "ok", label: "결재", type: "approval" },
  ],
};
const COPY = { _id: "f0", fields: [{ _id: "old-doc", label: "기안문", type: "docResponse" }, { _id: "ok0", label: "결재", type: "approval" }] };
const WRITABLE = [{ fieldId: "doc", label: "기안문", type: "docResponse" }, { fieldId: "ok", label: "결재", type: "approval" }];
const row = (id, form, status, at, html) => ({
  _id: id,
  form,
  _submittedAt: new Date(at),
  data: { [form === "f1" ? "doc" : "old-doc"]: html, [form === "f1" ? "ok" : "ok0"]: { overallStatus: status } },
});

describe("내가 전에 낸 응답 참고", () => {
  test("응답 문서는 표 칸·단락 줄을 살린 글로 읽는다", () => {
    expect(docText('<table><tr><th><p>제목</p></th><td><p>연차 신청</p></td></tr></table><p>1. 기간 &amp; 장소</p><p><img src="data:image/png;base64,AAAA"></p>')).toBe(
      "제목 | 연차 신청\n1. 기간 & 장소"
    );
  });

  test("반려는 빼고 승인된 것을 먼저, 그다음 최근 순으로 고른다", () => {
    const forms = new Map([["f1", FORM]]);
    const rows = [
      row("a", "f1", "pending", "2026-12-20", "a"),
      row("b", "f1", "approved", "2026-11-01", "b"),
      row("c", "f1", "rejected", "2026-12-21", "c"),
      row("d", "f1", "approved", "2026-12-01", "d"),
    ];
    expect(pickExampleRows(rows, forms).map((r) => r._id)).toEqual(["d", "b", "a"]);
  });

  test("복제된 양식의 응답은 칸 이름으로 맞추고 결재 칸은 싣지 않는다", () => {
    const text = exampleText(row("x", "f0", "approved", "2026-06-01", "<p>- 사유: 가족 행사</p>"), COPY, WRITABLE);
    expect(text).toBe("[기안문]\n- 사유: 가족 행사");
  });

  test("이 사용자가 낸 제출본만 찾는다", async () => {
    const calls = [];
    const chain = (value) => ({ select: () => chain(value), limit: () => chain(value), sort: () => chain(value), lean: async () => value });
    const deps = {
      AltForm: { findById: () => chain(FORM), find: (q) => (calls.push(q), chain([COPY])) },
      AltSheetRow: { find: (q) => (calls.push(q), chain([row("r1", "f0", "approved", "2026-06-01", "<p>휴가를 신청함.</p>")])) },
    };
    const out = await loadOwnResponseExamples({ academyId: "a", user: { _id: "u1" }, formId: "f1", writableFields: WRITABLE, deps });
    expect(out).toEqual(["[기안문]\n휴가를 신청함."]);
    expect(calls[0]).toMatchObject({ school: "s1", title: "휴가 기안" });
    expect(calls[1]).toMatchObject({ _respondent: "u1", isDraft: { $ne: true }, isActive: true });
    expect(calls[1].form.$in).toEqual(["f1", "f0"]);
  });

  test("계획 카드 건수는 칸 목록 없이 이 양식의 칸으로 센다", async () => {
    const chain = (value) => ({ select: () => chain(value), limit: () => chain(value), sort: () => chain(value), lean: async () => value });
    const rows = [row("r1", "f1", "approved", "2026-06-01", "<p>신청함.</p>"), row("r2", "f1", "rejected", "2026-07-01", "<p>신청함.</p>")];
    const deps = { AltForm: { findById: () => chain(FORM), find: () => chain([]) }, AltSheetRow: { find: () => chain(rows) } };
    const out = await loadOwnResponseExamples({ academyId: "a", user: { _id: "u1" }, formId: "f1", countOnly: true, deps });
    expect(out).toHaveLength(1);
  });

  test("DB를 읽지 못하면 참고 없이 쓴다", async () => {
    const deps = { AltForm: { findById: () => { throw new Error("down"); } }, AltSheetRow: {} };
    await expect(loadOwnResponseExamples({ academyId: "a", user: { _id: "u1" }, formId: "f1", writableFields: WRITABLE, deps })).resolves.toEqual([]);
    expect(examplesSection([])).toBe("");
  });

  test("프롬프트 절은 말투만 따르고 사실은 옮기지 말라고 적는다", () => {
    const section = examplesSection(["[기안문]\n휴가를 신청함."]);
    expect(section).toContain("1건");
    expect(section).toContain("옮기지 마세요");
    expect(section).toContain("### 응답 1\n[기안문]\n휴가를 신청함.");
  });
});

test("빈 칸이 이어진 표 줄도 바로 읽는다", () => {
  const row = `<tr><td>이름</td>${"<td></td>".repeat(40)}<td>비고</td></tr>`;
  const started = Date.now();
  expect(docText(row)).toBe(`이름 |${" |".repeat(40)} 비고`);
  expect(Date.now() - started).toBeLessThan(1000);
});
