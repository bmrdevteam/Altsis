import { TAltForm } from "types/altForm";
import { TAltBoardRole, TBoard, TBoardMembers } from "types/board";
import { TUser } from "types/users";
import { isSchoolManager } from "utils/schoolManager";

export const emptyFormAccess = (): TBoardMembers => ({
  groups: { manager: false, teacher: false, student: false, parent: false },
  users: [],
});

/** 활동의 대상으로 고를 수 있는 역할 묶음(서버 utils/formAccess.js와 같다) */
export const FORM_MEMBER_GROUPS = ["manager", "teacher", "student", "parent"] as const;
export type TFormGroup = (typeof FORM_MEMBER_GROUPS)[number];
/** 작성 권한은 모든 응답을 보므로 학부모 전체에게는 열지 않는다. */
export const FORM_WRITER_GROUPS: readonly TFormGroup[] = ["manager", "teacher", "student"];

/** 대상에 든 묶음 안에서만 작성 권한을 남긴다. */
export const writerGroupsWithin = (writers: TBoardMembers["groups"], members: TBoardMembers["groups"]) => ({
  manager: writers.manager && members.manager,
  teacher: writers.teacher && members.teacher,
  student: writers.student && members.student,
});

export const isAccessListCustom = (access?: TBoardMembers | null): boolean => {
  if (!access) return false;
  return FORM_MEMBER_GROUPS.some((group) => access.groups?.[group]) || (access.users || []).length > 0;
};

export const userMatchesAccessList = (
  access: TBoardMembers | undefined,
  user: Pick<TUser, "_id" | "userId" | "auth" | "schools">,
  schoolRole?: string | null,
  schoolRef?: unknown
): boolean => {
  if (!access || !user) return false;
  const uid = String(user._id);
  if (
    (access.users || []).some(
      (u) =>
        String(u.user) === uid ||
        (!!user.userId && !!u.userId && u.userId === user.userId)
    )
  ) {
    return true;
  }
  const g = access.groups || { manager: false, teacher: false, student: false };
  if (g.manager && isSchoolManager(user, schoolRef)) {
    return true;
  }
  if (
    schoolRole &&
    schoolRole !== "manager" &&
    (g as Record<string, boolean>)[schoolRole]
  ) {
    return true;
  }
  return false;
};

const isFormStaff = (
  form: TAltForm,
  board: TBoard,
  user: Pick<TUser, "_id" | "auth" | "schools">,
  myRole: TAltBoardRole | null
) => {
  if (isSchoolManager(user, board.school || board.schoolId)) return true;
  if (form.creator != null && String(form.creator) === String(user._id)) {
    return true;
  }
  if (myRole === "admin") return true;
  if (
    board.creator != null &&
    String(board.creator) === String(user._id)
  ) {
    return true;
  }
  return false;
};

export const canViewAllRowsForm = (
  form: TAltForm,
  board: TBoard,
  user: Pick<TUser, "_id" | "userId" | "auth" | "schools">,
  myRole: TAltBoardRole | null,
  schoolRole?: string | null
): boolean => {
  if (isFormStaff(form, board, user, myRole)) return true;
  if (!myRole) return false;
  if (!isAccessListCustom(form.writers)) {
    return myRole === "admin" || myRole === "writer";
  }
  return userMatchesAccessList(
    form.writers,
    user,
    schoolRole,
    board.school || board.schoolId
  );
};

const isSeasonScopedBoard = (board: TBoard) =>
  board.scope === "season" && !!board.season;

const isUserAssignedToSchool = (
  user: Pick<TUser, "schools">,
  schoolId?: string
) => {
  if (!user.schools?.length || !schoolId) return false;
  const sid = String(schoolId);
  return user.schools.some(
    (s) => String(s.schoolId) === sid || String(s.school) === sid
  );
};

/** board.members가 없으면 레거시 permissionRead에서 변환 */
export const resolveBoardMembers = (board: TBoard): TBoardMembers => {
  if (board.members?.groups) return board.members;
  if (board.permissionRead) {
    return {
      groups: {
        manager: board.permissionRead.manager ?? true,
        teacher: board.permissionRead.teacher ?? true,
        student: board.permissionRead.student ?? true,
      },
      users: (board.permissionRead.exceptions || [])
        .filter((e) => e.isAllowed)
        .map((e) => ({
          user: e.user,
          userId: e.userId,
          userName: e.userName,
        })),
    };
  }
  return { groups: { manager: true, teacher: true, student: true }, users: [] };
};

/** board.writers가 없으면 레거시 permissionWrite에서 변환 */
export const resolveBoardWriters = (board: TBoard): TBoardMembers => {
  if (board.writers?.groups) return board.writers;
  if (board.permissionWrite) {
    return {
      groups: {
        manager: board.permissionWrite.manager ?? true,
        teacher: board.permissionWrite.teacher ?? true,
        student: board.permissionWrite.student ?? false,
      },
      users: (board.permissionWrite.exceptions || [])
        .filter((e) => e.isAllowed)
        .map((e) => ({ user: e.user, userId: e.userId, userName: e.userName })),
    };
  }
  return {
    groups: { manager: true, teacher: true, student: false },
    users: [],
  };
};

const lookupAltBoardRole = (
  board: TBoard,
  userOid: string
): TAltBoardRole | undefined => {
  const roles = board.altBoardRole;
  if (!roles || !userOid) return undefined;
  return (
    (roles[userOid] as TAltBoardRole | undefined) ||
    undefined
  );
};

const isBoardMemberAsUser = (
  board: TBoard,
  user: Pick<TUser, "_id" | "auth" | "userId" | "schools">,
  schoolRole?: string | null
): boolean => {
  if (board.creator != null && String(board.creator) === String(user._id)) {
    return true;
  }
  if (board.isDefault) return true;
  const userOid = String(user._id);
  if (lookupAltBoardRole(board, userOid)) return true;
  const members = resolveBoardMembers(board);
  if (
    members.users?.some(
      (u) =>
        String(u.user) === userOid ||
        (!!user.userId && !!u.userId && u.userId === user.userId)
    )
  ) {
    return true;
  }
  if (isSchoolManager(user, board.school || board.schoolId) && members.groups?.manager) return true;
  if (schoolRole === "teacher" && members.groups?.teacher) return true;
  if (schoolRole === "student" && members.groups?.student) return true;
  if (schoolRole === "parent" && members.groups?.parent) return true;
  // 역할을 모를 때만 학교 소속으로 본다. 역할이 있으면 위의 묶음만 따른다(서버 services/boards.js와 같다).
  if (
    !schoolRole &&
    !isSeasonScopedBoard(board) &&
    isUserAssignedToSchool(user, board.schoolId) &&
    (members.groups?.teacher || members.groups?.student)
  ) {
    return true;
  }
  return false;
};

export const getMyAltBoardRole = (
  board: TBoard,
  user:
    | Pick<TUser, "_id" | "auth" | "userId" | "schools">
    | null
    | undefined,
  schoolRole?: string | null
): TAltBoardRole | null => {
  if (!user) return null;
  if (user.auth === "admin") return "admin";
  if (board.creator != null && String(board.creator) === String(user._id)) {
    return "admin";
  }
  const explicit =
    lookupAltBoardRole(board, user._id) ||
    lookupAltBoardRole(board, String(user._id));
  if (explicit) return explicit;
  if (isBoardMemberAsUser(board, user, schoolRole)) return "respondent";
  return null;
};

/** 낼 수 있는 사람. staff·작성 권한 우회 없음. 할 일은 owesForm. */
export const isFormRespondent = (
  form: TAltForm,
  user: Pick<TUser, "_id" | "userId" | "auth" | "schools"> | null | undefined,
  myRole: TAltBoardRole | null,
  schoolRole?: string | null,
  schoolRef?: unknown
): boolean => {
  if (!user || !myRole) return false;
  if (!isAccessListCustom(form.members)) return true;
  return userMatchesAccessList(form.members, user, schoolRole, schoolRef);
};

/** 할 일·미제출로 보일 사람. 응답자를 따로 정하지 않은 활동은 만든 사람과 운영자·작성자를 뺀다(서버 altForms.js owesForm과 같다). */
export const owesForm = (
  form: TAltForm,
  user: Pick<TUser, "_id" | "userId" | "auth" | "schools"> | null | undefined,
  myRole: TAltBoardRole | null,
  schoolRole?: string | null,
  schoolRef?: unknown
): boolean => {
  if (!isFormRespondent(form, user, myRole, schoolRole, schoolRef)) return false;
  if (isAccessListCustom(form.members)) return true;
  return myRole === "respondent" && String(form.creator ?? "") !== String(user?._id);
};

export const selectedIdsFromAccess = (access?: TBoardMembers | null): string[] =>
  (access?.users || []).map((u) => String(u.user));
