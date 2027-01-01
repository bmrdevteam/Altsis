/**
 * 학교 기록(Archive) 한 항목을 이 사용자가 이 학생에 대해 고칠 수 있는지 정한다.
 *
 * #1149 2단계: 학생 기록 화면(controllers/archives.updateByRegistration)과 Alter(save_student_records)가
 * 판정을 따로 들고 있어, Alter는 학생 본인 경로를 보지 못했다(양식상 학생이 고칠 수 있는 자기 기록도 "권한 없음").
 * 이제 둘 다 이 함수 하나로 정한다. 판정 순서는 컨트롤러가 쓰던 그대로다.
 *  1. 학교 관리자 + authManager "viewAndEdit" → 그 학교 학생 전부
 *  2. 학생 본인 + authStudent "viewAndEdit" → 자기 기록
 *  3. authTeacher "viewAndEditStudents" → 그 학생 학기에 교사로 등록돼 있으면 그 학기 학생 전부
 *  4. authTeacher "viewAndEditMyStudents" → 그 학생 등록의 담임·부담임이 나일 때
 * 막히면 까닭을 코드로 돌려준다. NO_PERMISSION_PATH: 양식 권한상 나에게 길이 없음,
 * STUDENT_OUT_OF_SCOPE: 길은 있지만 이 학생은 내 범위 밖(담임 아님·등록 없음).
 *
 * 보기는 decideArchiveView가 같은 순서로 정한다. 교사의 「보기만」 권한(viewStudents·viewMyStudents)은
 * 보기 판정에만 길이 있고, 쓰기 판정에서는 길이 없다. 권한 값의 뜻은 utils/archiveAccessLevels.js 한 곳에 있다.
 */
import { isParentOf } from "./parentAccess.js";
import {
  archiveTeacherAccess,
  managerCanUseArchive,
  parentCanViewArchive,
  studentCanViewArchive,
} from "../utils/archiveAccessLevels.js";

export const ARCHIVE_DENIED = Object.freeze({
  NO_PERMISSION_PATH: "NO_PERMISSION_PATH",
  STUDENT_OUT_OF_SCOPE: "STUDENT_OUT_OF_SCOPE",
});

const idText = (value) => String(value?._id ?? value ?? "");

/** 항목의 교사 쓰기 경로: "all"(그 학기 학생 전부) | "mine"(담임·부담임 학생) | "". 「보기만」 권한은 "". */
export const archiveTeacherPath = (item) => {
  const access = archiveTeacherAccess(item);
  return access.canEdit ? access.scope : "";
};

/** 항목의 교사 보기 경로: 쓰기 권한이든 「보기만」 권한이든 그 범위. */
export const archiveTeacherViewPath = (item) => archiveTeacherAccess(item).scope;

/** 그 학생 등록의 담임·부담임이 나인지. */
export const isHomeroomOf = (studentReg, userId) => {
  const me = idText(userId);
  return Boolean(me) && (idText(studentReg?.teacher) === me || idText(studentReg?.subTeacher) === me);
};

/**
 * 본문으로 받은 학생 등록이 이 기록(Archive)의 학생·학교 것인지.
 * 교사 경로는 이 등록으로 판정하므로, 다른 학생 등록(내 반 학생 등)을 내밀어 남의 기록을 고치지 못하게 한다.
 * 같은 학생 기록을 여러 교사가 함께 고치는 것은 막지 않는다.
 */
export const registrationOwnsArchive = (studentReg, archive) =>
  Boolean(studentReg && archive) &&
  idText(studentReg.user) === idText(archive.user) &&
  idText(studentReg.school) === idText(archive.school);

const allow = (path) => ({ ok: true, path });
const deny = (code, status) => ({ ok: false, code, status });

/**
 * @param {object} item 학교 기록 양식 항목(School.formArchive[])
 * @param {{ manager?: boolean, self?: boolean, userId?: unknown, studentReg?: object|null, teacher?: boolean, parentAccount?: boolean }} facts
 *   manager: 그 학교 관리자, self: 그 기록이 내 것, studentReg: 그 학생 등록(undefined는 아직 읽지 않음, null은 없음),
 *   teacher: 그 학생 학기에 내가 교사로 등록돼 있음,
 *   parentAccount: 학부모 전용 계정(전에 담임이어서 등록에 이름이 남아 있어도 교사 길이 없다, services/duty.js)
 * @returns {{ ok: true, path: "manager"|"studentSelf"|"teacherAll"|"teacherMine" }
 *   | { ok: false, code: string, status: number }
 *   | { ok: false, pending: "all"|"mine" }} pending: 학생 등록(과 교사 등록)을 읽은 뒤 다시 부른다.
 *   status는 컨트롤러가 보내던 것과 같다(교사 경로에서 막히면 403, 경로가 없으면 400).
 */
export const decideArchiveEdit = (item, facts = {}) => {
  if (!item) return deny(ARCHIVE_DENIED.NO_PERMISSION_PATH, 404);
  if (facts.manager && managerCanUseArchive(item)) return allow("manager");
  if (facts.self && item.authStudent === "viewAndEdit") return allow("studentSelf");
  return decideTeacher(archiveTeacherPath(item), facts);
};

/** 교사 경로 판정(보기·쓰기 공통). teacherPath가 ""이면 길이 없다. */
const decideTeacher = (teacherPath, facts) => {
  if (!teacherPath || facts.parentAccount) return deny(ARCHIVE_DENIED.NO_PERMISSION_PATH, 400);
  if (facts.studentReg === undefined) return { ok: false, pending: teacherPath };
  if (!facts.studentReg) return deny(ARCHIVE_DENIED.STUDENT_OUT_OF_SCOPE, 403);
  if (teacherPath === "all") return facts.teacher ? allow("teacherAll") : deny(ARCHIVE_DENIED.NO_PERMISSION_PATH, 403);
  return isHomeroomOf(facts.studentReg, facts.userId) ? allow("teacherMine") : deny(ARCHIVE_DENIED.STUDENT_OUT_OF_SCOPE, 403);
};

/**
 * 이 사용자가 이 학생 기록의 이 항목을 볼 수 있는지. 인자와 돌려주는 모양은 decideArchiveEdit과 같다.
 * 학생 본인은 authStudent "view"·"viewAndEdit", 교사는 쓰기 권한과 「보기만」 권한 모두 길이 있다.
 * 학부모는 authParent "view"이고 그 학생 등록에 학부모로 연결돼 있을 때 본다(쓰기 판정에는 학부모 길이 없다).
 */
export const decideArchiveView = (item, facts = {}) => {
  if (!item) return deny(ARCHIVE_DENIED.NO_PERMISSION_PATH, 404);
  if (facts.manager && managerCanUseArchive(item)) return allow("manager");
  if (facts.self && studentCanViewArchive(item)) return allow("studentSelf");
  if (parentCanViewArchive(item) && isParentOf(facts.studentReg, facts.userId)) return allow("parent");
  return decideTeacher(archiveTeacherViewPath(item), facts);
};

/**
 * 학생 기록 전체(문서 출력 등)에서 이 사용자가 볼 수 있는 항목 이름. facts는 학생 등록까지 읽어 둔 것이어야 한다.
 * @param {object[]} formArchive School.formArchive
 * @returns {Set<string>}
 */
export const archiveViewableLabels = (formArchive, facts = {}) =>
  new Set(
    (Array.isArray(formArchive) ? formArchive : [])
      .filter((item) => decideArchiveView(item, facts).ok)
      .map((item) => item.label)
  );

/**
 * 학생을 정하기 전, 이 항목에서 내가 고칠 수 있는 범위. Alter가 고칠 수 있는 항목과 학생 목록을 줄일 때 쓴다.
 * 학생 한 명마다의 최종 판정은 decideArchiveEdit이 한다.
 * @param {{ manager?: boolean, teacher?: boolean, student?: boolean }} who
 *   teacher: 이번 학기 이 학교 교사 등록, student: 이번 학기 이 학교 학생 등록(자기 기록)
 * @returns {"all"|"mine"|"self"|""}
 */
export const archiveEditScope = (item, { manager = false, teacher = false, student = false } = {}) => {
  if (!item) return "";
  if (manager && managerCanUseArchive(item)) return "all";
  if (teacher && archiveTeacherPath(item)) return archiveTeacherPath(item);
  if (student && item.authStudent === "viewAndEdit") return "self";
  return "";
};

/** 이 항목을 누가 고칠 수 있게 양식이 정했는지(막혔을 때 안내 문구). */
export const archiveEditorsText = (item) => {
  const who = [];
  if (managerCanUseArchive(item)) who.push("학교 관리자");
  const teacherPath = archiveTeacherPath(item);
  if (teacherPath === "all") who.push("이번 학기 교사");
  if (teacherPath === "mine") who.push("담임·부담임 교사");
  if (item?.authStudent === "viewAndEdit") who.push("학생 본인");
  return who.length ? who.join("·") : "아무도(양식에서 수정 권한이 꺼져 있음)";
};
