import { teacherArchiveAccess } from "types/schools";
import { archiveFieldColumns, canEditArchiveItem } from "./archiveColumns";
import { archiveAccess } from "./archiveAccess";

const item = (authTeacher: string, authManager = "undefined") =>
  ({ label: "상담 요약", dataType: "array", fields: [], authTeacher, authManager, authStudent: "undefined" }) as any;

describe("교사 「보기만」 권한", () => {
  test("권한 값은 범위와 쓰기 여부로 풀리고, 기존 값의 뜻은 그대로다", () => {
    expect(teacherArchiveAccess("viewAndEditStudents")).toEqual({ scope: "all", canEdit: true });
    expect(teacherArchiveAccess("viewAndEditMyStudents")).toEqual({ scope: "mine", canEdit: true });
    expect(teacherArchiveAccess("viewStudents")).toEqual({ scope: "all", canEdit: false });
    expect(teacherArchiveAccess("viewMyStudents")).toEqual({ scope: "mine", canEdit: false });
    expect(teacherArchiveAccess("undefined")).toEqual({ scope: "", canEdit: false });
    expect(teacherArchiveAccess("toString")).toEqual({ scope: "", canEdit: false });
  });

  test("보기만 권한이면 고칠 수 없지만 화면은 열린다", () => {
    expect(canEditArchiveItem(item("viewMyStudents"), false)).toBe(false);
    expect(canEditArchiveItem(item("viewStudents"), false)).toBe(false);
    expect(canEditArchiveItem(item("viewAndEditMyStudents"), false)).toBe(true);
    expect(canEditArchiveItem(item("viewStudents", "viewAndEdit"), true)).toBe(true);
    const school = { formArchive: [item("viewMyStudents")] };
    expect(archiveAccess({ school, label: "상담 요약", isManager: false, isTeacher: true }).kind).toBe("ok");
  });

  test("고칠 수 없으면 칸 머리는 글로만 보인다", () => {
    const fields = [
      { label: "날짜", type: "input" as const },
      { label: "분류", type: "select" as const, options: ["상담", "면담"] },
    ];
    expect(archiveFieldColumns(fields, false)).toEqual([
      { text: "날짜", key: "날짜" },
      { text: "분류", key: "분류" },
    ]);
    expect(archiveFieldColumns(fields, true)[1]).toMatchObject({ type: "select", option: ["상담", "면담"] });
    expect(archiveFieldColumns(fields, true, new Set(["분류"]))).toHaveLength(1);
  });
});
