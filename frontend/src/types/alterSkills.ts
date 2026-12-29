/** Alter 사용자 정의 스킬. 학교는 서버가 학기로 정하고, 도구는 서버의 읽기 도구 목록 안에서만 고른다. */
export type TAlterCustomSkillVisibility = "personal" | "shared" | "school";

export type TAlterCustomSkillInput = {
  name: string;
  when: string;
  prompt: string;
  tools: string[];
};

/** 절차문에서 숨은 지시로 보이는 말. 저장은 막지 않고 표시만 한다. */
export type TAlterCustomSkillWarning = { code: string; label: string; excerpt: string };

/** 고치기 전 내용. 고칠 수 있는 사람에게만, 새것부터 온다. */
export type TAlterCustomSkillVersion = TAlterCustomSkillInput & {
  _id: string;
  savedAt: string | null;
  savedByName: string;
};

export type TAlterCustomSkill = TAlterCustomSkillInput & {
  _id: string;
  visibility: TAlterCustomSkillVisibility;
  ownerName: string;
  mine: boolean;
  canEdit: boolean;
  canPromote: boolean;
  editorName?: string;
  warnings?: TAlterCustomSkillWarning[];
  versions?: TAlterCustomSkillVersion[];
  createdAt?: string;
  updatedAt?: string;
};
