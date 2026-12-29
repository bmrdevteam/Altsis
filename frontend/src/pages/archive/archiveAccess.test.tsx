import { archiveAccess } from "./archiveAccess";

const form = (label: string, authManager = "viewAndEdit", authTeacher = "undefined") =>
  ({ label, dataType: "array", fields: [], authManager, authTeacher, authStudent: "undefined" }) as any;

describe("archiveAccess (#1379)", () => {
  test("a form moved to the trash stays on screen with a notice, not a missing alert", () => {
    const school = { formArchive: [form("상담 기록")], deletedFormArchive: [{ ...form("[피클 시험] 24R 양식"), deletedAt: "2026-12-16" }] };
    const access = archiveAccess({ school, label: "[피클 시험] 24R 양식", isManager: true, isTeacher: false });
    expect(access.kind).toBe("trashed");
    expect(access.kind !== "ok" && access.message).toContain("휴지통");
  });
  test("a name that is nowhere is still reported as missing", () => {
    const access = archiveAccess({ school: { formArchive: [] }, label: "없는 양식", isManager: true, isTeacher: false });
    expect(access.kind).toBe("missing");
  });
  test("permissions follow the old rule: manager with viewAndEdit, or teacher with any teacher permission", () => {
    const school = { formArchive: [form("A", "view", "viewAndEditMyStudents")] };
    expect(archiveAccess({ school, label: "A", isManager: true, isTeacher: false }).kind).toBe("denied");
    expect(archiveAccess({ school, label: "A", isManager: false, isTeacher: true }).kind).toBe("ok");
    expect(archiveAccess({ school: { formArchive: [form("B")] }, label: "B", isManager: true, isTeacher: false }).kind).toBe("ok");
  });
});
