import { SCHOOLS_TABLE, loadSchoolRows } from "../../src/services/alterSearchSchools.js";

describe("학사 검색 학교 표(#1220)", () => {
  test("학원의 모든 학교를 이름·아이디와 내가 속했는지·지금 학교인지로", async () => {
    const rows = await loadSchoolRows({
      academyId: "dayeval",
      user: { schools: [{ school: "s2" }] },
      school: { _id: "s2" },
      load: async () => [
        { _id: "s1", schoolId: "altschool", schoolName: "Alt 학교" },
        { _id: "s2", schoolId: "dayeval", schoolName: "시험용 햇살중학교" },
      ],
    });
    expect(rows).toEqual([
      { id: "s1", school_name: "Alt 학교", school_code: "altschool", is_member: 0, is_current: 0 },
      { id: "s2", school_name: "시험용 햇살중학교", school_code: "dayeval", is_member: 1, is_current: 1 },
    ]);
    expect(SCHOOLS_TABLE.columns.map((col) => col.name)).toEqual(Object.keys(rows[0]));
  });
});
