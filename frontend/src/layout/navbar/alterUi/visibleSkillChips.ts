import { TAlterSkillId } from "contexts/alterContext";

const MODES: TAlterSkillId[] = ["agent", "search", "chat"];

/** Draft chips a locked conversation can select. form-draft is staff-only. */
export const LOCKED_CHIP_SKILLS: TAlterSkillId[] = [
  "form-draft",
  "syllabus-draft",
  "evaluation-draft",
  "archive-draft",
  "document-draft",
  "document-review",
  "form-response-draft",
  "activity-draft",
  "assessment-grade",
];

/**
 * 학교 업무 칩. 이번 학기 교사 등록이 있으면 화면과 관계없이 보인다.
 * 칩을 누른 채 보낸 질문만 그 스킬(읽기 도구와 절차)로 돈다.
 */
export const SCHOOL_WORK_CHIPS: TAlterSkillId[] = [
  "class-review",
  "student-support",
  "admin-brief",
];

export const isSchoolWorkChip = (skill: TAlterSkillId) =>
  SCHOOL_WORK_CHIPS.includes(skill);

/** 학교 업무 칩은 학생이 아닌 교사 등록에만 보인다. 백엔드 스킬 권한과 같다. */
export const canUseSchoolWorkChips = (auth = "", registrationRole = "") => {
  const formStaff = auth === "owner" || auth === "admin" || auth === "manager";
  const student =
    !formStaff && (registrationRole === "student" || auth === "student");
  return !student && registrationRole === "teacher";
};

export const isLockedChip = (skill: TAlterSkillId) =>
  LOCKED_CHIP_SKILLS.includes(skill);

/** Pressing the selected draft chip again clears it. Mode chips stay selected. */
export const nextSkillOnChipClick = (
  current: TAlterSkillId,
  clicked: TAlterSkillId
): TAlterSkillId => {
  if (
    current === clicked &&
    (isLockedChip(clicked) || isSchoolWorkChip(clicked))
  )
    return "chat";
  return clicked;
};

export type VisibleSkillChipArgs = {
  auth?: string;
  registrationRole?: string;
  suggested?: TAlterSkillId[];
  selected?: TAlterSkillId;
};

/**
 * Mode chips always show. Draft chips are page suggestions ∩ role allowance.
 * Students see only the agent chip (student mode). Members without a teacher
 * registration see no draft chips.
 * form-draft is owner, admin, and manager only. A chip already selected in
 * the current conversation stays visible when the role allows it.
 */
export const visibleSkillChips = ({
  auth = "",
  registrationRole = "",
  suggested = [],
  selected,
}: VisibleSkillChipArgs): TAlterSkillId[] => {
  const formStaff = auth === "owner" || auth === "admin" || auth === "manager";
  const student =
    !formStaff && (registrationRole === "student" || auth === "student");
  // 학생 모드는 에이전트 대화 하나만. 서버도 학생에게는 에이전트 턴만 연다.
  if (student) return ["agent"];
  const teacher = formStaff || (!student && registrationRole === "teacher");
  const allowed = new Set<TAlterSkillId>(MODES);
  if (teacher) {
    for (const id of LOCKED_CHIP_SKILLS) {
      if (id === "form-draft" && !formStaff) continue;
      allowed.add(id);
    }
  }
  const out: TAlterSkillId[] = [];
  const push = (id?: TAlterSkillId) => {
    if (!id || !allowed.has(id) || out.includes(id)) return;
    out.push(id);
  };
  // 스킬 권한은 교사 등록으로 본다. 등록 없는 관리자에게는 보이지 않는다.
  if (canUseSchoolWorkChips(auth, registrationRole)) {
    SCHOOL_WORK_CHIPS.forEach((id) => allowed.add(id));
  }
  MODES.forEach(push);
  SCHOOL_WORK_CHIPS.forEach(push);
  suggested.forEach(push);
  push(selected);
  return out;
};
