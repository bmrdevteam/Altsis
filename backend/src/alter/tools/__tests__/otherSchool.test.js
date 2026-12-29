import { loadOtherSchoolNote, otherSchoolIn, otherSchoolNote } from "../lib/otherSchool.js";

const schools = [
  { _id: "s1", schoolName: "시험용 햇살중학교", schoolId: "dayeval" },
  { _id: "s2", schoolName: "Alt 학교", schoolId: "altschool" },
  { _id: "s3", schoolName: "햇살중학교", schoolId: "sunny" },
];

describe("다른 학교 이름이 나온 요청의 범위(#1381)", () => {
  test("다른 학교 이름·학교 ID를 찾고, 지금 학교 이름 안의 글자는 세지 않는다", () => {
    expect(otherSchoolIn("Alt 학교 학생 명단 보여 줘.", schools, "s1")?._id).toBe("s2");
    expect(otherSchoolIn("altschool 명단", schools, "s1")?._id).toBe("s2");
    expect(otherSchoolIn("시험용 햇살중학교 학생 명단", schools, "s1")).toBeNull();
    expect(otherSchoolIn("햇살중학교 명단", schools, "s1")?._id).toBe("s3");
    expect(otherSchoolIn("우리 학교 명단", schools, "s1")).toBeNull();
  });

  test("등록 안 된 학교는 볼 수 없다고, 등록된 학교는 학교를 바꾸라고 적는다", () => {
    const denied = otherSchoolNote({ other: schools[1], currentName: "시험용 햇살중학교", registered: false });
    expect(denied).toContain("「Alt 학교」가 나옵니다");
    expect(denied).toContain("볼 수 없습니다");
    expect(denied).toContain("대신 답하지");
    const allowed = otherSchoolNote({ other: schools[1], currentName: "시험용 햇살중학교", registered: true });
    expect(allowed).toContain("「Alt 학교」로 바꾼 뒤");
  });

  test("계정의 학교 목록으로 등록 여부를 본다", async () => {
    const base = { academyId: "a", school: { _id: "s1", schoolName: "시험용 햇살중학교" }, deps: { loadAcademySchools: async () => schools } };
    const note = await loadOtherSchoolNote({ ...base, user: { schools: [{ school: "s1" }] } }, "Alt 학교 학생 명단 보여 줘.");
    expect(note).toContain("등록돼 있지 않아");
    const mine = await loadOtherSchoolNote({ ...base, user: { schools: [{ school: "s1" }, { school: "s2" }] } }, "Alt 학교 학생 명단");
    expect(mine).toContain("등록돼 있습니다");
    expect(await loadOtherSchoolNote({ ...base, user: {} }, "수업 목록")).toBe("");
  });
});
