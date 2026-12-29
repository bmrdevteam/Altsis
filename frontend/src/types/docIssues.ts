import {
  TApprovalApprover,
  TApprovalCirculationMode,
  TApprovalLineStepDef,
  TApprovalValueV2,
} from "utils/approvalLine";

/** 양식 보기: 발급본만 · 실시간 · 둘 다 */
export type TIssueView = "live" | "issued" | "both";

/** 출력 양식의 발급 설정(Form.issue) */
export type TIssueSettings = {
  view: TIssueView;
  request: boolean;
  direct: boolean;
  /** 학생·학부모 화면의 인쇄 단추 */
  print: boolean;
  approvalLine: {
    steps: TApprovalLineStepDef[];
    circulation: { mode: TApprovalCirculationMode; users: TApprovalApprover[] };
  };
};

export type TDocTarget = {
  registration: string;
  user: string;
  userId: string;
  userName: string;
  grade?: string;
};

export type TDocIssue = {
  _id: string;
  form: string;
  formTitle: string;
  no: string;
  edition: number;
  target: TDocTarget;
  from: { kind: "request" | "direct"; request?: string };
  status: "issued" | "replaced" | "revoked";
  issuedBy?: TApprovalApprover;
  issuedAt: string;
  revokedAt?: string;
  reason?: string;
  /** 발급 뒤 기록·평가가 바뀌었는지(최신 판만) */
  changed: boolean;
};

export type TDocIssueRender = {
  form: { title: string; data: any[] };
  dbData: any;
  filled?: Record<string, string>;
};

export type TDocRequest = {
  _id: string;
  form: string;
  formTitle: string;
  requester: TApprovalApprover & { role?: string };
  target: TDocTarget;
  purpose: string;
  approval: TApprovalValueV2;
  status: "pending" | "rejected" | "issued" | "cancelled" | "failed";
  issue?: string;
  createdAt: string;
  updatedAt: string;
};

export const DEFAULT_ISSUE_SETTINGS: TIssueSettings = {
  view: "live",
  request: false,
  direct: false,
  print: true,
  approvalLine: { steps: [], circulation: { mode: "off", users: [] } },
};

/** 저장된 값이 없거나 모자라면 기본값으로 채운다(서버 issueSettings와 같은 규칙). */
export const readIssueSettings = (raw: any): TIssueSettings => ({
  view: raw?.view === "issued" || raw?.view === "both" ? raw.view : "live",
  request: raw?.request === true,
  direct: raw?.direct === true,
  print: raw?.print !== false,
  approvalLine: {
    steps: Array.isArray(raw?.approvalLine?.steps) ? raw.approvalLine.steps : [],
    circulation: {
      mode: raw?.approvalLine?.circulation?.mode || "off",
      users: raw?.approvalLine?.circulation?.users || [],
    },
  },
});
