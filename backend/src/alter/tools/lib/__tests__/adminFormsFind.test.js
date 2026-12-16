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
