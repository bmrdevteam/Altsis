/** 소유자가 등록한 외부 MCP 서버. 토큰은 서버에만 있다. */
export type TAlterMcpServerTool = {
  name: string;
  title: string;
  description: string;
  readOnlyHint: boolean;
  allowed: boolean;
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
