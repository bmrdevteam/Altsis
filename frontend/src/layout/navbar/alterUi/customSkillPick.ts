import { TAlterSkillId } from "contexts/alterContext";

/** 내 스킬을 고른 채 보낼 때만 요청에 스킬 id를 붙인다. 에이전트로 보낼 때만 붙는다. */
export const customSkillRequestFields = (skill: TAlterSkillId, customSkillId: string) =>
  customSkillId && skill === "agent" ? { customSkillId } : {};

/** 목록에서 사라진 스킬(지워졌거나 학기가 바뀜)은 고른 상태에서 뺀다. */
export const keepPickedSkill = (picked: string, skills: { _id: string }[]) =>
  picked && skills.some((skill) => skill._id === picked) ? picked : "";
