/** 외부 AI 연결(MCP)용 개인 접근 토큰. 원문은 만들 때 한 번만 받는다. */
export type TAlterAccessToken = {
  _id: string;
  name: string;
  hint: string;
  season: string;
  createdAt?: string;
  expiresAt: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  active: boolean;
};
