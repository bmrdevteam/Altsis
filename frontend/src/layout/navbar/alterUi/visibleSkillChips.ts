import { TAlterSkillId } from "contexts/alterContext";

/**
 * 대화 모드는 챗봇과 에이전트 둘이다. 챗봇이 기본이고(2026-12-21 계획 3단계: 에이전트는 Alt가 커서 가벼운 말은 챗봇),
 * 내 자료를 보거나 일을 시키는 말은 서버가 「에이전트로」 단추를 낸다(routes/alterTurnSkill.js chatHandoff).
 * 검색·수업 점검·학생 지원·행정 정리는 에이전트로 합쳤다(2026-12-10).
 */
const MODES: TAlterSkillId[] = ["chat", "agent"];

/** 에이전트로 합친 예전 모드. 예전 대화에서 되살려도 에이전트로 보낸다. */
export const MERGED_INTO_AGENT: TAlterSkillId[] = [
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
  "deck-draft",
  "sheet-draft",
  "site-draft",
  "image-draft",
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

/** Pressing the selected draft chip again clears it back to the default mode (챗봇). Mode chips stay selected. */
export const nextSkillOnChipClick = (
  current: TAlterSkillId,
  clicked: TAlterSkillId
): TAlterSkillId => {
  if (
    current === clicked &&
    (isLockedChip(clicked) || isSchoolWorkChip(clicked))
  )
    return "chat";
  return unifySkill(clicked);
};

export type VisibleSkillChipArgs = {
  auth?: string;
  registrationRole?: string;
  suggested?: TAlterSkillId[];
  selected?: TAlterSkillId;
  /** 학원이 이미지 생성을 켰는가. 켰으면 어느 화면에서나 「이미지」가 있다. */
  images?: boolean;
  /** 학원이 에이전트를 껐는가. 껐으면 대화 모드는 챗봇뿐이다. 학생 모드는 제 스위치를 따른다. */
  agentOff?: boolean;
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
  images = false,
  agentOff = false,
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
      if (id === "image-draft" && !images) continue;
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
  push("image-draft");
  return agentOff ? out.filter((id) => id !== "agent") : out;
};
