/**
 * 내가 결재할 문서 발급 신청(결재 대기 목록·Alter get_pending_approvals).
 * 알림·발급 모듈을 끌어오지 않는 가벼운 읽기만 둔다(도구 레지스트리가 불러도 무겁지 않게).
 */
import { DocRequest } from "../models/index.js";

/** 이 사람이 결재할 차례인 신청 조건. */
export const myTurnQuery = (schoolId, userId) => ({
  school: schoolId,
  status: "pending",
  "approval.currentApproverUserId": userId,
});

/**
 * 결재 대기 항목 꼴(보드 결재 대기와 같은 칸 이름)로 돌려준다.
 * @returns {Promise<object[]>}
 */
export const listDocApprovalTodos = async (academyId, schoolId, userId, limit = 20) => {
  if (!schoolId || !userId) return [];
  const rows = await DocRequest(academyId)
    .find(myTurnQuery(schoolId, userId))
    .select("formTitle target purpose approval createdAt")
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  return rows.map((row) => ({
    kind: "approve",
    source: "doc",
    requestId: String(row._id),
    formTitle: row.formTitle,
    respondentName: row.target?.userName,
    stepLabel: row.approval?.steps?.[row.approval?.currentStep]?.label,
    purpose: row.purpose,
    submittedAt: row.createdAt,
  }));
};
