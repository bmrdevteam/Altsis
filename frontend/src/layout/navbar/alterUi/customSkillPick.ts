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

/**
 * 쓴 말 없이 보내기로 바로 돌릴 내 스킬. 절차가 스킬에 적혀 있어 더 쓸 말이 없는데도 보내기가 꺼져 있었다(#2666).
 * 방금 그 스킬이 답했으면 빈 칸의 Enter로 또 돌지 않는다.
 */
export const skillToRun = (
  picked: string,
  skills: { _id: string; name: string }[],
  last: { customSkill?: TAlterCustomSkillLabel | null } | undefined
) => (last?.customSkill?.id === picked ? undefined : skills.find((skill) => skill._id === picked));

/** 목록에서 사라진 스킬(지워졌거나 학기가 바뀜)은 고른 상태에서 뺀다. */
export const keepPickedSkill = (picked: string, skills: { _id: string }[]) =>
  picked && skills.some((skill) => skill._id === picked) ? picked : "";
