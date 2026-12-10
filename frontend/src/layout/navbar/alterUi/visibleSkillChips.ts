import { TAlterSkillId } from "contexts/alterContext";

/**
 * 대화 모드는 에이전트 하나다(2026-12-10). 챗봇·검색·수업 점검·학생 지원·행정 정리는
 * 칩마다 쓸 수 있는 도구가 묶여 서로 못 하는 일이 많았다. 에이전트가 질문을 보고 그 절차를 고른다.
 */
const MODES: TAlterSkillId[] = ["agent"];

/** 에이전트로 합친 예전 모드. 예전 대화에서 되살려도 에이전트로 보낸다. */
export const MERGED_INTO_AGENT: TAlterSkillId[] = [
  "chat",
  "search",
  "class-review",
  "student-support",
  "admin-brief",
];

/** 화면에 보일 모드. 합친 모드는 에이전트로 본다. */
export const unifySkill = (skill: TAlterSkillId): TAlterSkillId =>
  MERGED_INTO_AGENT.includes(skill) ? "agent" : skill;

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
    return "agent";
  return unifySkill(clicked);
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
  // 학교 업무 칩은 에이전트로 합쳐 따로 보이지 않는다.
  MODES.forEach(push);
  suggested.map(unifySkill).forEach(push);
  if (selected) push(unifySkill(selected));
  return out;
};
