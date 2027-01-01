import { adminFormElsewhere, screenAdminFormSaved } from "../adminForms.js";
import getCurrentScreen from "../../defs/getCurrentScreen.tool.js";
import { recordFormElsewhere } from "../recordFormFind.js";
import { toolNamesWithDigits } from "../../../core/quotedName.js";
import { mustSayLines, stated } from "../../../core/counts.js";

const admin = { _id: "u1", auth: "admin" };
const titles = [
  "[Muse 시험] 12월15일 양식(점검)",
  "[Muse 시험] 신청 양식 2",
  "[Muse 시험] 12월15일 양식",
  "[Muse 시험] 방과후 신청 확인서 1933",
  "[Muse 시험] 복사·이름변경 검증 20261215-1955",
  "[Muse 시험] 신청 양식 2 사본 새벽",
];

describe("이름이 맞는 관리자 양식을 모두 준다(#1242 21라운드)", () => {
  it("6개면 6개를 다 적고, 개수를 답이 지킬 사실로 낸다", async () => {
    const rows = titles.map((title, i) => ({ _id: `f${i}`, title, type: "print" }));
    const out = await adminFormElsewhere({ academyId: "a", user: admin, deps: { findAdminForms: async () => rows } }, "[Muse 시험]");
    for (const title of titles) expect(out.summary).toContain(`「${title}」`);
    expect(out.summary).toContain("6개");
    expect(mustSayLines(out.mustSay)).toEqual(["이름이 맞는 관리자 양식: 6개"]);
    expect(out.summary).toContain("찾거나 보여 달라는 요청이면");
    // 숫자가 든 제목은 답을 손볼 때 요일을 끼우지 않는 이름이 된다.
    expect(toolNamesWithDigits(out)).toContain("[Muse 시험] 12월15일 양식");
  });

  it("다른 학교 양식은 화면과 같이 빼고, 하나면 개수 사실을 내지 않는다", async () => {
    const rows = [
      { _id: "f1", title: "[Muse 시험] 신청 양식 2", type: "print" },
      { _id: "f2", title: "[Muse 시험] 다른 학교", type: "print", school: "other" },
    ];
    const out = await adminFormElsewhere({ academyId: "a", user: { _id: "u1", auth: "member", schools: [] }, deps: { findAdminForms: async () => rows } }, "[Muse 시험]");
    expect(out).toBeNull();
    // 계정은 멤버여도 학교에서 관리자로 정한 사람은 양식 화면을 연다. 다른 학교 양식은 여전히 뺀다.
    const head = { _id: "u2", auth: "member", schools: [{ school: "own", schoolAuth: "manager" }] };
    const found = await adminFormElsewhere({ academyId: "a", user: head, deps: { findAdminForms: async () => rows } }, "[Muse 시험]");
    expect(found.summary).toContain("신청 양식 2");
    expect(found.summary).not.toContain("다른 학교");
    const mine = await adminFormElsewhere({ academyId: "a", user: admin, deps: { findAdminForms: async () => rows.slice(0, 1) } }, "[Muse 시험]");
    expect(mustSayLines(mine.mustSay)).toEqual([]);
  });
});

describe("「이 양식 저장하고 다시 열어줘」(#846 재검증)", () => {
  it("이름 없이 가리키면 화면의 관리자 양식을 찾아 마지막 저장 시각과 바로가기를 준다", async () => {
    const page = { pageType: "form-editor", chatSnapshot: { summary: "관리자 양식 — [Muse 시험] 신청 양식 2", items: [{ title: "[Muse 시험] 신청 양식 2", fields: { 유형: "출력" } }] } };
    const rows = [{ _id: "f1", title: "[Muse 시험] 신청 양식 2", type: "print", updatedAt: "2026-12-17T04:30:00Z" }];
    const findAdminForms = async (query) => (query.includes("신청 양식 2") ? rows : []);
    const out = await adminFormElsewhere({ academyId: "a", user: admin, pageContext: page, deps: { findAdminForms } }, "이 양식");
    expect(out.summary).toContain("마지막 저장은");
    expect(out.summary).toContain("화면의 「저장」");
    expect(out.links[0].path).toBe("/admin/forms/f1");
  });
});

describe("「이 양식 저장됐어?」(#846 45R)", () => {
  const page = (fields) => ({ pageType: "form-editor", chatSnapshot: { summary: "관리자 양식 — 1229 학생 명부", items: [{ title: "1229 학생 명부", fields: { 유형: "출력", ...fields } }] } });
  const rows = [
    { _id: "f1", title: "1229 학생 명부", type: "print", updatedAt: "2026-12-17T04:30:00Z" },
    { _id: "f2", title: "1229 학생 명부", type: "print", updatedAt: "2026-12-16T04:30:00Z" },
  ];
  const deps = { findAdminForms: async () => rows };
  it("화면 양식 id로 서버 저장 시각·다시 열 주소를 찾고, 저장 안 한 고침을 함께 알린다", async () => {
    const out = await screenAdminFormSaved({ academyId: "a", user: admin, deps, pageContext: page({ 양식ID: "f2", 저장전고침: "화면에 저장 안 한 고침이 있음" }) });
    expect(out.line).toContain("서버에 저장된 관리자 양식");
    expect(out.line).toContain("/admin/forms/f2");
    expect(out.line).toContain("아직 저장하지 않은 고침");
    expect(out.links[0].path).toBe("/admin/forms/f2");
    // 같은 이름이 둘인데 id가 없으면 단정하지 않는다.
    expect(await screenAdminFormSaved({ academyId: "a", user: admin, deps, pageContext: page({}) })).toBeNull();
  });
  it("화면 읽기 결과에 서버 저장 상태를 붙인다", async () => {
    const out = await getCurrentScreen.handler({ academyId: "a", user: admin, deps, pageContext: page({ 양식ID: "f1", 저장상태: "화면 고침이 모두 저장됨" }) });
    expect(out.summary).toContain("## 서버 저장 상태(코드)");
    expect(out.summary).not.toContain("아직 저장하지 않은 고침");
    expect(out.links[0].path).toBe("/admin/forms/f1");
  });
});

describe("기록 양식 항목 다시 열기(#846 45R)", () => {
  const school = { formArchive: [{ label: "[피클 시험] 45R 임시 기록" }, { label: "소감" }], deletedFormArchive: [] };
  const ctx = { academyId: "a", school: { _id: "s1" }, user: { _id: "u1", auth: "admin" }, deps: { loadRecordFormSchool: async () => school } };
  it("이름이 기록 양식 항목 하나면 그 항목 편집 창을 여는 바로가기를 준다(#1159 49R)", async () => {
    const out = await recordFormElsewhere(ctx, "'[피클 시험] 45R 임시 기록'");
    expect(out.summary).toContain("기록 양식 항목");
    expect(out.links[0]).toEqual({ kind: "page", title: "「[피클 시험] 45R 임시 기록」 기록 항목 열기", path: `/admin/schools/s1?item=${encodeURIComponent("[피클 시험] 45R 임시 기록")}#기록` });
    expect(await recordFormElsewhere(ctx, "없는 양식")).toBeNull();
    expect(await recordFormElsewhere({ ...ctx, user: { _id: "t", auth: "member", schools: [] } }, "소감")).toBeNull();
  });
});
