import { TAlterSkillId } from "contexts/alterContext";

/** 내 스킬을 고른 채 보낼 때만 요청에 스킬 id를 붙인다. 에이전트로 보낼 때만 붙는다. */
export const customSkillRequestFields = (skill: TAlterSkillId, customSkillId: string) =>
  customSkillId && skill === "agent" ? { customSkillId } : {};

export type TAlterCustomSkillLabel = { id: string; name: string };

/** 서버가 준 스킬 표시를 믿기 전에 모양만 본다. 이상하면 붙이지 않는다. */
export const customSkillLabel = (value: unknown): TAlterCustomSkillLabel | null => {
  const v = value as { id?: unknown; name?: unknown } | null;
  return v && typeof v.id === "string" && typeof v.name === "string" && v.name.trim()
    ? { id: v.id, name: v.name.trim() }
    : null;
};

/** 목록에서 사라진 스킬(지워졌거나 학기가 바뀜)은 고른 상태에서 뺀다. */
export const keepPickedSkill = (picked: string, skills: { _id: string }[]) =>
  picked && skills.some((skill) => skill._id === picked) ? picked : "";
