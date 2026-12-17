/**
 * 학생 기록 수정 권한 판정 하나(#1149 2단계). 화면(controllers/archives.updateByRegistration)과
 * Alter(save_student_records)가 같은 함수를 쓰므로, 4역할 × 경로 표로 판정과 Alter의 범위가 같은지 본다.
 */
import {
  archiveEditScope,
  archiveEditorsText,
  archiveTeacherPath,
  archiveTeacherViewPath,
  archiveViewableLabels,
  decideArchiveEdit,
  decideArchiveView,
  registrationOwnsArchive,
} from "../../src/services/archiveAuthority.js";
import { ARCHIVE_TEACHER_LEVELS, archiveTeacherAccess } from "../../src/utils/archiveAccessLevels.js";
import { inScope } from "../../src/alter/tools/lib/archiveWrite.js";

const ME = "u-me";
const items = {
  managerEdit: { label: "학적 메모", authManager: "viewAndEdit" },
  teacherAll: { label: "상담기록", authTeacher: "viewAndEditStudents" },
  teacherMine: { label: "진로 희망", authTeacher: "viewAndEditMyStudents", authStudent: "view" },
  studentEdit: { label: "자기소개", authStudent: "viewAndEdit" },
  closed: { label: "비공개", authManager: "view", authTeacher: "view", authStudent: "view" },
};
const myStudent = { _id: "r1", user: "u-s1", teacher: ME, season: "season1" };
const otherStudent = { _id: "r2", user: "u-s2", teacher: "u-t9", season: "season1" };
const mySelf = { _id: "r3", user: ME, teacher: "u-t9", season: "season1" };

// 역할: 학교 관리자(등록 없음), 담임 교사, 담임 아닌 교사, 학생 본인
const roles = {
  manager: { who: { manager: true }, facts: (reg) => ({ manager: true, self: reg.user === ME, studentReg: reg, teacher: false }) },
  homeroom: { who: { teacher: true }, facts: (reg) => ({ self: reg.user === ME, studentReg: reg, teacher: true }) },
  otherTeacher: { who: { teacher: true }, facts: (reg) => ({ self: reg.user === ME, studentReg: reg, teacher: true }) },
  student: { who: { student: true }, facts: (reg) => ({ self: reg.user === ME, studentReg: reg, teacher: false }) },
};
const targets = { homeroom: myStudent, otherTeacher: otherStudent, manager: otherStudent, student: mySelf };

const decide = (item, role, reg) => decideArchiveEdit(item, { userId: ME, ...roles[role].facts(reg) });

describe("decideArchiveEdit: 화면의 저장 규칙 그대로", () => {
  test.each([
    ["managerEdit", "manager", true, "manager"],
    ["managerEdit", "homeroom", false, "NO_PERMISSION_PATH"],
    ["managerEdit", "student", false, "NO_PERMISSION_PATH"],
    ["teacherAll", "otherTeacher", true, "teacherAll"],
    ["teacherAll", "student", false, "NO_PERMISSION_PATH"],
    ["teacherAll", "manager", false, "NO_PERMISSION_PATH"],
    ["teacherMine", "homeroom", true, "teacherMine"],
    ["teacherMine", "otherTeacher", false, "STUDENT_OUT_OF_SCOPE"],
    ["teacherMine", "student", false, "STUDENT_OUT_OF_SCOPE"],
    ["studentEdit", "student", true, "studentSelf"],
    ["studentEdit", "homeroom", false, "NO_PERMISSION_PATH"],
    ["closed", "manager", false, "NO_PERMISSION_PATH"],
  ])("%s · %s", (itemKey, role, ok, what) => {
    const out = decide(items[itemKey], role, targets[role]);
    expect(out.ok).toBe(ok);
    expect(ok ? out.path : out.code).toBe(what);
  });

  test("학생 등록을 아직 읽지 않았으면 교사 경로를 알려 주고, 등록이 없으면 범위 밖", () => {
    expect(decideArchiveEdit(items.teacherMine, { userId: ME })).toEqual({ ok: false, pending: "mine" });
    expect(decideArchiveEdit(items.teacherAll, { userId: ME })).toEqual({ ok: false, pending: "all" });
    expect(decideArchiveEdit(items.teacherAll, { userId: ME, studentReg: null })).toMatchObject({ code: "STUDENT_OUT_OF_SCOPE", status: 403 });
    // 컨트롤러가 보내던 상태: 교사 경로가 없는 항목은 400, 교사 경로에서 막히면 403.
    expect(decideArchiveEdit(items.closed, { userId: ME }).status).toBe(400);
    expect(decide(items.teacherMine, "otherTeacher", otherStudent).status).toBe(403);
  });

  test("부담임도 담임과 같다", () => {
    expect(decideArchiveEdit(items.teacherMine, { userId: ME, studentReg: { subTeacher: ME } }).path).toBe("teacherMine");
  });
});

describe("Alter의 범위(archiveEditScope + inScope)는 학생마다 decideArchiveEdit과 같다", () => {
  for (const [itemKey, item] of Object.entries(items)) {
    for (const role of Object.keys(roles)) {
      test(`${itemKey} · ${role}`, () => {
        const scope = archiveEditScope(item, roles[role].who);
        // 학기마다 한 사람은 등록 하나: 학생 역할은 자기 등록만, 교사는 학생 등록들을 본다.
        // 담임·부담임은 그 학기 교사 등록이 있는 사람이라, 교사 등록 없는 관리자는 담임인 학생이 없다.
        const pool = role === "student" ? [mySelf] : role === "manager" ? [otherStudent] : [myStudent, otherStudent];
        for (const reg of pool) {
          expect(Boolean(scope) && inScope(scope, reg, ME)).toBe(decide(item, role, reg).ok);
        }
      });
    }
  }
});

test("막혔을 때 누가 고칠 수 있는지 양식 그대로 말한다", () => {
  expect(archiveEditorsText(items.teacherMine)).toBe("담임·부담임 교사");
  expect(archiveEditorsText({ authManager: "viewAndEdit", authStudent: "viewAndEdit" })).toBe("학교 관리자·학생 본인");
  expect(archiveEditorsText(items.closed)).toMatch(/꺼져 있음/);
});

describe("교사 「보기만」 권한", () => {
  const viewAll = { label: "출결 메모", authTeacher: "viewStudents" };
  const viewMine = { label: "상담 요약", authTeacher: "viewMyStudents" };

  test("권한 값은 범위와 쓰기 여부로 풀리고, 기존 값의 뜻은 그대로다", () => {
    expect(ARCHIVE_TEACHER_LEVELS).toEqual(["undefined", "viewAndEditStudents", "viewAndEditMyStudents", "viewStudents", "viewMyStudents"]);
    expect(archiveTeacherAccess(items.teacherAll)).toEqual({ scope: "all", canEdit: true });
    expect(archiveTeacherAccess(items.teacherMine)).toEqual({ scope: "mine", canEdit: true });
    expect(archiveTeacherAccess(viewAll)).toEqual({ scope: "all", canEdit: false });
    expect(archiveTeacherAccess(viewMine)).toEqual({ scope: "mine", canEdit: false });
    expect(archiveTeacherAccess({ authTeacher: "toString" })).toEqual({ scope: "", canEdit: false });
    expect(archiveTeacherAccess(undefined)).toEqual({ scope: "", canEdit: false });
  });

  test("보기 경로는 있지만 쓰기 경로는 없다", () => {
    expect(archiveTeacherViewPath(viewAll)).toBe("all");
    expect(archiveTeacherPath(viewAll)).toBe("");
    expect(archiveTeacherViewPath(viewMine)).toBe("mine");
    expect(archiveTeacherPath(viewMine)).toBe("");
    expect(archiveEditScope(viewAll, { teacher: true })).toBe("");
    expect(archiveEditorsText(viewMine)).toMatch(/꺼져 있음/);
  });

  test("교사는 범위 안 학생만 보고, 어느 학생도 고치지 못한다", () => {
    const homeroom = { userId: ME, studentReg: myStudent, teacher: true };
    const other = { userId: ME, studentReg: otherStudent, teacher: true };
    expect(decideArchiveView(viewMine, homeroom)).toEqual({ ok: true, path: "teacherMine" });
    expect(decideArchiveView(viewMine, other)).toMatchObject({ ok: false, code: "STUDENT_OUT_OF_SCOPE" });
    expect(decideArchiveView(viewAll, other)).toEqual({ ok: true, path: "teacherAll" });
    expect(decideArchiveView(viewAll, { ...other, teacher: false })).toMatchObject({ ok: false, status: 403 });
    for (const facts of [homeroom, other]) {
      expect(decideArchiveEdit(viewAll, facts)).toMatchObject({ ok: false, code: "NO_PERMISSION_PATH" });
      expect(decideArchiveEdit(viewMine, facts)).toMatchObject({ ok: false, code: "NO_PERMISSION_PATH" });
    }
  });
});

describe("decideArchiveView: 화면의 보기 규칙", () => {
  test("학생 본인은 view·viewAndEdit 항목만, 쓰기 권한 있는 교사·관리자는 보기도 된다", () => {
    const self = { userId: ME, self: true, studentReg: mySelf, teacher: false };
    expect(decideArchiveView(items.teacherMine, self).ok).toBe(true);
    expect(decideArchiveView(items.studentEdit, self).ok).toBe(true);
    expect(decideArchiveView(items.teacherAll, self).ok).toBe(false);
    expect(decideArchiveView(items.managerEdit, { userId: ME, manager: true, studentReg: otherStudent }).ok).toBe(true);
    expect(decideArchiveView(items.teacherAll, { userId: ME, studentReg: otherStudent, teacher: true }).ok).toBe(true);
    expect(decideArchiveView(items.closed, { userId: ME, studentReg: myStudent, teacher: true }).ok).toBe(false);
  });

  test("문서 출력은 볼 수 있는 항목 이름만 남긴다", () => {
    const formArchive = [items.managerEdit, items.teacherAll, items.teacherMine, items.studentEdit, items.closed, { label: "출결 메모", authTeacher: "viewStudents" }];
    const otherTeacher = { userId: ME, studentReg: otherStudent, teacher: true };
    expect([...archiveViewableLabels(formArchive, otherTeacher)]).toEqual(["상담기록", "출결 메모"]);
    const student = { userId: ME, self: true, studentReg: mySelf, teacher: false };
    expect([...archiveViewableLabels(formArchive, student)]).toEqual(["진로 희망", "자기소개", "비공개"]);
    expect(archiveViewableLabels(undefined, student).size).toBe(0);
  });
});

describe("registrationOwnsArchive", () => {
  const archive = { user: "u1", school: "s1" };
  it("같은 학생·학교 등록이면 true", () => {
    expect(registrationOwnsArchive({ user: "u1", school: "s1" }, archive)).toBe(true);
  });
  it("다른 학생이거나 다른 학교, 등록이 없으면 false", () => {
    expect(registrationOwnsArchive({ user: "u2", school: "s1" }, archive)).toBe(false);
    expect(registrationOwnsArchive({ user: "u1", school: "s2" }, archive)).toBe(false);
    expect(registrationOwnsArchive(null, archive)).toBe(false);
  });
});
