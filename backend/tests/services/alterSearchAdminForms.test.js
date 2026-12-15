import { loadAdminFormRows } from "../../src/services/alterSearchAdminForms.js";

/** 학사 검색의 관리자 양식 표(#1242): 양식 목록 화면과 같은 권한, 질문이 없는 틀. */
const manager = { _id: "u1", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };
const FORMS = [
  { _id: "a", title: "[Muse 시험] 신청 양식 2", type: "timetable", archived: false, userName: "관리자뮤즈", updatedAt: new Date("2026-12-15T13:00:00Z") },
  { _id: "b", title: "[Muse 시험] 방과후 신청 확인서", type: "print", archived: true, school: "s1" },
  { _id: "c", title: "다른 학교 양식", type: "syllabus", school: "s9" },
];

describe("admin_forms 표", () => {
  test("학교 관리자에게 보이는 관리자 양식을 종류·보관 여부와 함께 준다", async () => {
    const rows = await loadAdminFormRows({ user: manager, load: async () => FORMS });
    expect(rows.map((row) => row.title)).toEqual(["[Muse 시험] 신청 양식 2", "[Muse 시험] 방과후 신청 확인서"]);
    expect(rows[0]).toMatchObject({ form_type: "시간표", archived: 0, author: "관리자뮤즈", updated_at: "2026-12-15T13:00:00.000Z" });
    expect(rows[1]).toMatchObject({ form_type: "출력", archived: 1 });
  });

  test("관리자가 아니면 빈 표", async () => {
    expect(await loadAdminFormRows({ user: member, load: async () => FORMS })).toEqual([]);
  });
});
