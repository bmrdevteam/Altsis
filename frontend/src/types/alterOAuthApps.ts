/** 외부 AI 앱 로그인(MCP OAuth)으로 연결한 앱 한 줄. 토큰은 화면에 오지 않는다. */
export type TAlterOAuthApp = {
  _id: string;
  name: string;
  /** 허용한 뒤 돌아간 곳(호스트). 어느 앱인지 알아보는 데 쓴다. */
  host: string;
  season: string;
  createdAt?: string;
  expiresAt: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  active: boolean;
};

/** 동의 화면에 보일 것. */
export type TOAuthConsentInfo = {
  clientName: string;
  redirectHost: string;
  loopbackOnly: boolean;
  scope: string;
  mcpEnabled: boolean;
  tools: { name: string; label: string }[];
};
