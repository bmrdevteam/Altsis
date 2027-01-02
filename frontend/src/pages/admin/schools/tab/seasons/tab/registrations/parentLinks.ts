/**
 * 등록 표의 학부모·자녀 연결(#2363).
 * 연결은 학생 등록의 parents에만 저장된다. 학부모 쪽 「자녀」는 여기서 거꾸로 모아 보여 준다.
 */
import { TSeasonRegistration } from "types/seasons";

export type RegistrationView = "all" | "student" | "teacher" | "parent" | "cleanup";

/** 보기 단추. 이름은 사전(admin:seasons.reg.view.<value>)에서 그릴 때 찾는다. */
export const REGISTRATION_VIEWS: RegistrationView[] = ["all", "student", "teacher", "parent", "cleanup"];

/** 학부모(user _id) → 이 학기에 연결된 자녀 등록 */
export const childrenByParent = (
  registrations: TSeasonRegistration[]
): Map<string, TSeasonRegistration[]> => {
  const map = new Map<string, TSeasonRegistration[]>();
  for (const reg of registrations) {
    if (reg.role !== "student") continue;
    for (const parent of reg.parents ?? []) {
      const list = map.get(parent.user);
      if (list) list.push(reg);
      else map.set(parent.user, [reg]);
    }
  }
  return map;
};

/**
 * 정리 대상: 이 학기에 연결된 자녀가 없거나, 자녀 계정이 모두 비활성인 학부모.
 * 회수는 자동으로 하지 않는다. 관리자가 보고 비활성화한다.
 */
export const isCleanupTarget = (
  registration: TSeasonRegistration,
  children: Map<string, TSeasonRegistration[]>
): boolean => {
  if (registration.role !== "parent") return false;
  const mine = children.get(registration.user) ?? [];
  return mine.length === 0 || mine.every((child) => child.userActive === false);
};

export const filterRegistrations = (
  registrations: TSeasonRegistration[],
  view: RegistrationView
): TSeasonRegistration[] => {
  if (view === "all") return registrations;
  if (view === "cleanup") {
    const children = childrenByParent(registrations);
    return registrations.filter((reg) => isCleanupTarget(reg, children));
  }
  return registrations.filter((reg) => reg.role === view);
};

/** 표의 「학부모·자녀」 칸: 학생은 학부모 이름, 학부모는 자녀 이름 */
export const linkText = (
  registration: TSeasonRegistration,
  children: Map<string, TSeasonRegistration[]>
): string => {
  if (registration.role === "student") {
    return (registration.parents ?? []).map((parent) => parent.userName).join(", ");
  }
  if (registration.role === "parent") {
    return (children.get(registration.user) ?? []).map((child) => child.userName).join(", ");
  }
  return "";
};

export type ParentOption = { user: string; userId: string; userName: string };

/** 학부모로 고를 수 있는 사람: 이 학기에 학부모로 등록된 사람, 그다음 선생님(교사이면서 학부모). 지금 고치는 사람(editing)은 뺀다 */
export const parentOptions = (registrations: TSeasonRegistration[], editing: string[] = []): ParentOption[] => {
  const pick = (role: "parent" | "teacher") =>
    registrations
      .filter((reg) => reg.role === role && !editing.includes(reg.user))
      .map((reg) => ({ user: reg.user, userId: reg.userId, userName: reg.userName }));
  return [...pick("parent"), ...pick("teacher")];
};

/**
 * 일괄 수정에서 고친 값. undefined는 건드리지 않음(줄마다 지금 값을 둔다), null은 비움.
 * 건드리지 않은 칸까지 덮어쓰면, 학년이 다른 형제자매에게 학부모를 한 번에 연결할 때 학년·담임이 지워진다.
 */
export type BulkEdits = {
  /** 고르지 않으면 줄마다 지금 역할을 둔다 */
  role?: "teacher" | "student" | "parent";
  grade?: string;
  group?: string;
  teacher?: string | null;
  subTeacher?: string | null;
  /** 더할 학부모. 이미 연결된 학부모는 그대로 둔다(일괄 수정 화면에는 원래 연결이 보이지 않는다). 끊기는 한 명씩 「수정」에서 한다 */
  parents?: string[];
};

type BulkRow = Pick<TSeasonRegistration, "role" | "grade" | "group" | "teacher" | "subTeacher" | "parents">;

/** 한 줄의 수정 요청 본문 */
export const bulkUpdateData = (row: BulkRow, edits: BulkEdits) => ({
  role: edits.role ?? row.role ?? "student", // 역할이 없는 옛 등록은 전처럼 학생으로 둔다
  grade: edits.grade ?? row.grade,
  group: edits.group ?? row.group,
  teacher: edits.teacher === undefined ? row.teacher : edits.teacher ?? undefined,
  subTeacher: edits.subTeacher === undefined ? row.subTeacher : edits.subTeacher ?? undefined,
  ...((edits.role ?? row.role) === "student" && edits.parents?.length
    ? { parents: Array.from(new Set([...(row.parents ?? []).map((parent) => parent.user), ...edits.parents])) }
    : {}),
});
