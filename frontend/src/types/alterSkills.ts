/** Alter 사용자 정의 스킬. 학교는 서버가 학기로 정하고, 도구는 서버의 읽기 도구 목록 안에서만 고른다. */
export type TAlterCustomSkillVisibility = "personal" | "shared" | "school";

export type TAlterCustomSkillInput = {
  name: string;
  when: string;
  prompt: string;
  tools: string[];
};

export type TAlterCustomSkill = TAlterCustomSkillInput & {
  _id: string;
  visibility: TAlterCustomSkillVisibility;
  ownerName: string;
  mine: boolean;
  canEdit: boolean;
  canPromote: boolean;
  createdAt?: string;
  updatedAt?: string;
};
