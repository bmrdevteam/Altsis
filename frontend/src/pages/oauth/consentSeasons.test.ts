import { consentSeasons } from "./consentSeasons";

const user: any = {
  schools: [
    { school: "s1", schoolName: "햇살중" },
    { school: "s2", schoolName: "알트고" },
  ],
  registrations: [
    { season: "old", school: "s1", year: "2025", term: "2학기", isActivated: false, role: "teacher" },
    { season: "a", school: "s1", year: "2026", term: "2학기", isActivated: true, role: "teacher" },
    { season: "b", school: "s2", year: "2026", term: "2학기", isActivated: true, role: "teacher" },
    { season: "c", school: "s2", year: "2026", term: "1학기", isActivated: true, role: "student" },
  ],
};

describe("연결할 학교·학기", () => {
  it("지금 연 학기를 맨 앞에, 지난 학기를 뒤에 두고 학교 이름을 붙인다", () => {
    expect(consentSeasons(user, "b")).toEqual([
      { season: "b", label: "알트고 · 2026 2학기" },
      { season: "a", label: "햇살중 · 2026 2학기" },
      { season: "old", label: "햇살중 · 2025 2학기 (지난 학기)" },
    ]);
  });
  it("로그인하지 않았으면 비어 있다", () => {
    expect(consentSeasons(undefined)).toEqual([]);
  });
});
