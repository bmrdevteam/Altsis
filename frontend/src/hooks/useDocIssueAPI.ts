/**
 * @file 문서 자료·발급본·발급 신청 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import {
  TDocIssue,
  TDocIssueRender,
  TDocRequest,
  TIssueSettings,
} from "types/docIssues";
import { TApprovalApprover } from "utils/approvalLine";

const query = (params: Record<string, string | undefined>) => {
  const parts = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${key}=${encodeURIComponent(value as string)}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

export type TDocRequestApprovalInput = {
  steps: { mode: "pick" | "fixed"; approver?: TApprovalApprover }[];
  circulation?: TApprovalApprover[];
};

export default function useDocIssueAPI() {
  const database = useDatabase();

  /** 실시간 문서 자료(보는 사람 권한) */
  async function RDocData(params: { form: string; registration: string }) {
    const { dbData } = await database.R({ location: `docs/data${query(params)}` });
    return dbData;
  }

  /** 결재할 신청의 미리 보기: 발급될 모양(양식 항목 모두)과 양식 */
  async function RDocRequestPreview(request: string) {
    const data = await database.R({ location: `docs/data${query({ request })}` });
    return { dbData: data.dbData, form: data.form as { title: string; data: any[] }, filled: (data.filled || {}) as Record<string, unknown> };
  }

  async function RDocIssues(params: { registration: string; form?: string }) {
    const { issues } = await database.R({ location: `doc-issues${query(params)}` });
    return (issues || []) as TDocIssue[];
  }

  async function RDocIssue(id: string) {
    const data = await database.R({ location: `doc-issues/${id}` });
    return { issue: data.issue as TDocIssue, render: data.render as TDocIssueRender };
  }

  async function RDocIssueFileUrl(id: string, key: string) {
    const { preSignedUrl } = await database.R({
      location: `doc-issues/${id}/file${query({ key })}`,
    });
    return String(preSignedUrl || "");
  }

  /** 바로 발급 */
  async function CDocIssues(data: { form: string; registrations: string[]; filled?: Record<string, unknown> }) {
    const { issues } = await database.C({ location: "doc-issues", data });
    return (issues || []) as TDocIssue[];
  }

  async function CReissue(id: string) {
    const { issue } = await database.C({ location: `doc-issues/${id}/reissue`, data: {} });
    return issue as TDocIssue;
  }

  async function URevokeIssue(id: string, reason: string) {
    const { issue } = await database.U({ location: `doc-issues/${id}/revoke`, data: { reason } });
    return issue as TDocIssue;
  }

  async function RDocRequests(params: { view: "mine" | "todo" | "registration"; school?: string; registration?: string }) {
    const { requests } = await database.R({ location: `doc-requests${query(params)}` });
    return (requests || []) as TDocRequest[];
  }

  /** 신청 하나. 알림에서 그 문서를 열 때 쓴다 */
  async function RDocRequest(id: string) {
    const { request } = await database.R({ location: `doc-requests/${id}` });
    return request as TDocRequest;
  }

  async function RDocRequestCandidates(school: string) {
    const { candidates } = await database.R({ location: `doc-requests/candidates${query({ school })}` });
    return (candidates || []) as TApprovalApprover[];
  }

  async function CDocRequest(data: {
    form: string;
    registration: string;
    filled?: Record<string, unknown>;
    purpose: string;
    approval: TDocRequestApprovalInput;
  }) {
    const { request } = await database.C({ location: "doc-requests", data });
    return request as TDocRequest;
  }

  async function UDocRequestApproval(id: string, data: { status: "approved" | "rejected"; reason?: string }) {
    const result = await database.U({ location: `doc-requests/${id}/approval`, data });
    return { request: result.request as TDocRequest, issued: !!result.issued };
  }

  async function UDocRequestCancel(id: string) {
    const { request } = await database.U({ location: `doc-requests/${id}/cancel`, data: {} });
    return request as TDocRequest;
  }

  async function CDocRequestIssue(id: string) {
    const { request } = await database.C({ location: `doc-requests/${id}/issue`, data: {} });
    return request as TDocRequest;
  }

  async function UFormIssue(formId: string, data: TIssueSettings) {
    const { form } = await database.U({ location: `forms/${formId}/issue`, data });
    return form;
  }

  return {
    RDocData,
    RDocRequestPreview,
    RDocIssues,
    RDocIssue,
    RDocIssueFileUrl,
    CDocIssues,
    CReissue,
    URevokeIssue,
    RDocRequests,
    RDocRequest,
    RDocRequestCandidates,
    CDocRequest,
    UDocRequestApproval,
    UDocRequestCancel,
    CDocRequestIssue,
    UFormIssue,
  };
}
