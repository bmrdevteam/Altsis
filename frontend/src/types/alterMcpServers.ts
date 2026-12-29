/** 외부 도구 인자 하나. 소유자가 허용한 인자만 학교 밖으로 보낸다(기본 차단, #880). */
export type TAlterMcpToolField = {
  key: string;
  required: boolean;
  /** 학생 이름·연락처·평가처럼 보여 허용할 수 없는 인자. */
  sensitive: boolean;
  allowed: boolean;
};

/** 소유자가 등록한 외부 MCP 서버. 토큰은 서버에만 있다. */
export type TAlterMcpServerTool = {
  name: string;
  title: string;
  description: string;
  readOnlyHint: boolean;
  allowed: boolean;
  /** 예전 서버 응답에는 없을 수 있다. */
  fields?: TAlterMcpToolField[];
};

export type TAlterMcpServer = {
  _id: string;
  name: string;
  url: string;
  hasToken: boolean;
  enabled: boolean;
  serverName: string;
  lastSyncedAt: string | null;
  lastError: string;
  tools: TAlterMcpServerTool[];
};
