import { adminFormNoResponses, screenAdminForm } from "../adminForms.js";
import getFormSubmissionStatus from "../../defs/getFormSubmissionStatus.tool.js";
import { pickReadableForm } from "../readableForm.js";

const editorPage = (title, kind = "시간표") => ({
  pageType: "form-editor",
  chatSnapshot: { summary: `관리자 양식 — ${title}`, items: [{ title, fields: { 유형: kind, 블록수: "2" } }] },
});
const listPage = { pageType: "form-editor", chatSnapshot: { summary: "관리자 양식 목록(…). 지금 탭: 시간표", items: [{ title: "가", fields: { 종류: "시간표" } }] } };
const admin = { _id: "u1", auth: "admin" };

describe("관리자 양식은 응답을 받지 않는다(#1184 #1195)", () => {
  it("양식 편집 화면에서 지금 연 관리자 양식을 읽는다. 목록 화면이나 다른 화면은 아니다", () => {
    expect(screenAdminForm(editorPage("[Muse 시험] 신청 양식 2"))).toEqual({ title: "[Muse 시험] 신청 양식 2", type: "timetable" });
    expect(screenAdminForm(listPage)).toBeNull();
    expect(screenAdminForm({ pageType: "board", chatSnapshot: editorPage("x").chatSnapshot })).toBeNull();
  });

  it("이름이 없거나 지금 연 양식 이름이면 응답 기능이 없다고 준다", async () => {
    const ctx = { academyId: "a", user: admin, pageContext: editorPage("[Muse 시험] 신청 양식 2") };
    const none = await adminFormNoResponses(ctx, "");
    expect(none.code).toBe("ADMIN_FORM_NO_RESPONSES");
    expect(none.summary).toContain("「[Muse 시험] 신청 양식 2」는 관리자 양식(시간표 틀)입니다");
    expect(none.summary).toContain("응답 0건이 아니라 응답 기능이 없는 양식");
    expect((await adminFormNoResponses(ctx, "「[Muse 시험] 신청 양식 2」")).code).toBe("ADMIN_FORM_NO_RESPONSES");
  });

  it("화면 밖에서는 이름이 똑같은 관리자 양식만 본다", async () => {
    const findAdminForms = jest.fn(async () => [{ _id: "f1", title: "밤 점검 신청 양식 사본", type: "print" }, { _id: "f2", title: "밤 점검 신청 양식", type: "print" }]);
    const ctx = { academyId: "a", user: admin, deps: { findAdminForms } };
    const hit = await adminFormNoResponses(ctx, "밤 점검 신청 양식");
    expect(hit.summary).toContain("관리자 양식(출력 틀)");
    const partial = await adminFormNoResponses({ ...ctx, deps: { findAdminForms: async () => [{ _id: "f1", title: "밤 점검 신청 양식 사본", type: "print" }] } }, "밤 점검");
    expect(partial).toBeNull();
    // 관리자가 아니면 관리자 양식을 찾지 않는다.
    expect(await adminFormNoResponses({ ...ctx, user: { auth: "member" } }, "밤 점검 신청 양식")).toBeNull();
  });

  it("제출 현황: 이름 없이 보드 화면이나 메시지 창에서 물으면 연 보드의 활동을 본다", async () => {
    const loadSubmissionStatus = jest.fn(async () => ({ summary: "제출 3명", forms: [] }));
    const ctx = { academyId: "a", user: admin, school: { _id: "s" }, registration: { role: "teacher" }, loadSubmissionStatus };
    await getFormSubmissionStatus.handler({ ...ctx, pageContext: { boardId: "b".repeat(24) } }, {});
    expect(loadSubmissionStatus.mock.calls[0][0]).toMatchObject({ boardId: "b".repeat(24), query: "" });
    await getFormSubmissionStatus.handler({ ...ctx, pageContext: { boardId: "b".repeat(24) } }, { query: "과학 퀴즈" });
    expect(loadSubmissionStatus.mock.calls[1][0]).toMatchObject({ boardId: "", query: "과학 퀴즈" });
  });

  it("제출 현황: 화면의 관리자 양식이면 「찾을 수 없다」 대신 그 사실을 준다", async () => {
    const loadSubmissionStatus = jest.fn(async () => ({ summary: "양식을 찾을 수 없습니다.", error: "양식을 찾을 수 없습니다.", forms: [] }));
    const base = { academyId: "a", user: admin, school: { _id: "s" }, registration: { role: "teacher" }, loadSubmissionStatus };
    const ctx = { ...base, pageContext: editorPage("[Muse 시험] 복사·이름변경 검증") };
    const byName = await getFormSubmissionStatus.handler(ctx, { query: "[Muse 시험] 복사·이름변경 검증" });
    expect(byName.code).toBe("ADMIN_FORM_NO_RESPONSES");
    expect(byName.forms).toEqual([]);
    const bare = await getFormSubmissionStatus.handler(ctx, {});
    expect(bare.code).toBe("ADMIN_FORM_NO_RESPONSES");
    // 활동을 찾으면 그대로 준다.
    const found = { summary: "제출 3명", forms: [{ title: "x" }] };
    const ok = await getFormSubmissionStatus.handler({ ...ctx, loadSubmissionStatus: async () => found }, { query: "x" });
    expect(ok).toBe(found);
  });

  it("응답 읽기: 활동에서 못 찾은 이름이 관리자 양식이면 그 사실을 오류 글로 준다", async () => {
    const ctx = {
      academyId: "a",
      user: admin,
      pageContext: editorPage("[Muse 시험] 신청 양식 2"),
      deps: { readableFormPairs: async () => ({ visible: [], hiddenClass: [] }) },
    };
    const named = await pickReadableForm(ctx, "[Muse 시험] 신청 양식 2");
    expect(named.code).toBe("ADMIN_FORM_NO_RESPONSES");
    expect(named.error).toContain("관리자 양식(시간표 틀)");
    const bare = await pickReadableForm(ctx, "");
    expect(bare.code).toBe("ADMIN_FORM_NO_RESPONSES");
  });
});

describe("관리자 양식 화면의 활동 설정(#1222 재검증)", () => {
  it("화면의 관리자 양식을 가리키면 다른 활동을 찾지 않고 설정이 없다고 한다", async () => {
    const { pointedActivity } = await import("../activityTarget.js");
    const got = await pointedActivity({ pageContext: editorPage("[Muse 시험] 신청 양식 2") }, "'[Muse 시험] 신청 양식 2'");
    expect(got.text).toBe("");
    expect(got.error).toContain("공개·마감 같은 활동 설정이 없어");
    expect((await pointedActivity({ pageContext: editorPage("[Muse 시험] 신청 양식 2") }, "이 양식")).error).toContain("관리자 양식");
  });
  it("다른 활동 이름이면 그대로 찾는다", async () => {
    const { pointedActivity } = await import("../activityTarget.js");
    expect(await pointedActivity({ pageContext: editorPage("[Muse 시험] 신청 양식 2") }, "독서 신청")).toEqual({ text: "독서 신청" });
  });
});
