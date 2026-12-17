import { adminFormElsewhere } from "../adminForms.js";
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
