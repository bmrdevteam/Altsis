import { parentArchiveLabels, parentNavLinks } from "./parentNav";

const form = (label: string, authParent?: "view" | "undefined") =>
  ({ label, dataType: "array", fields: [], authTeacher: "undefined", authStudent: "view", authManager: "undefined", authParent } as const);

describe("학부모 사이드바", () => {
  test("기록은 학부모 조회 권한이 있는 양식만", () => {
    const school = { formArchive: [form("인적 사항", "view"), form("상담 기록"), form("출결", "view")] };
    expect(parentArchiveLabels(school)).toEqual(["인적 사항", "출결"]);
    const archive = parentNavLinks(school).find((link) => link.title === "childArchive");
    expect(archive?.subLink?.map((sub) => sub.path)).toEqual(["/childArchive/인적 사항", "/childArchive/출결"]);
  });

  test("볼 수 있는 양식이 없으면 기록 메뉴가 없다", () => {
    expect(parentNavLinks({ formArchive: [form("상담 기록")] }).map((link) => link.title)).toEqual(["courses", "docs"]);
    expect(parentNavLinks(null).map((link) => link.title)).toEqual(["courses", "docs"]);
  });

  test("수업 목록 스위치가 꺼져 있으면 수업 메뉴가 없다", () => {
    expect(
      parentNavLinks({ formArchive: [], parentAccess: { courses: false } }).map((link) => link.title)
    ).toEqual(["docs"]);
  });
});
