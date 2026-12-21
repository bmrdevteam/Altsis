/**
 * 문서 발급 신청과 결재.
 *
 * 결재선은 양식마다(Form.issue.approvalLine) 정하고, 결재 값은 보드 결재 칸과 같은 v2 꼴이다.
 * 그래서 만들기·검사·승인·반려는 utils/approvalLine.js 함수를 그대로 쓴다. 보드에 묶인 것은 결재자 후보뿐이라
 * 후보만 학교에서 모은다(그 학교 이번 학기 교사와 학교 관리자). 마지막 승인 때 services/docIssue.js로 발급한다.
 */
import { logger } from "../log/logger.js";
import { DocRequest, Registration, User } from "../models/index.js";
import {
  applyApprovalAction,
  approvalNotificationTitle,
  buildApprovalOnSubmit,
  recipientsForFinalApprovalResult,
  validateApprovalSubmit,
} from "../utils/approvalLine.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { candidateMap } from "./workflowCandidates.js";
import { issueApprovalField } from "./printForms.js";
import { issueDocument } from "./docIssue.js";
import { sendAutoNotification } from "./notifications.js";

const CANDIDATE_LIMIT = 500;
const PURPOSE_MAX = 200;

/**
 * 문서 신청의 결재·회람 후보: 그 학교 활성 학기 교사 + 그 학교 관리자.
 * @returns {Promise<Map<string, { user: any, userId: string, userName: string }>>}
 */
export const loadDocApprovalCandidates = async (academyId, schoolId) => {
  const [teachers, users] = await Promise.all([
    Registration(academyId)
      .find({ school: schoolId, role: "teacher", isActivated: true })
      .select("user userId userName")
      .limit(CANDIDATE_LIMIT)
      .lean(),
    User(academyId)
      .find({ $or: [{ "schools.school": schoolId }, { auth: "admin" }] })
      .select("userId userName auth schools")
      .limit(CANDIDATE_LIMIT)
      .lean(),
  ]);
  const managers = users
    .filter((user) => isSchoolManager(user, schoolId))
    .map((user) => ({ user: user._id, userId: user.userId, userName: user.userName }));
  return candidateMap(
    teachers.map((reg) => ({ user: reg.user, userId: reg.userId, userName: reg.userName })),
    managers
  );
};

/** 결재가 한 번이라도 움직였는지(움직였으면 신청자가 취소할 수 없다). */
export const approvalTouched = (approval) =>
  (approval?.steps || []).some(
    (step) => step?.actedAt || step?.status === "approved" || step?.status === "rejected"
  );

const notify = (args) =>
  sendAutoNotification(args).catch((err) =>
    logger.warn(`docRequest notification failed: ${err?.message || err}`)
  );

const personOf = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

const requestTitle = (request, kind, stepLabel) =>
  approvalNotificationTitle({ title: request.formTitle }, {}, kind, stepLabel);

/** 결재 요청 알림(첫 결재자·다음 결재자). */
const notifyApprover = (academyId, request, approver, fromUser) => {
  if (!approver?.userId) return;
  notify({
    academyId,
    toUserList: [approver],
    notificationType: "altFormApprovalRequest",
    category: "문서",
    title: `${request.target?.userName || ""} ${request.formTitle} 발급 결재 요청`.trim(),
    description: request.purpose || "",
    relatedEntity: { type: "docRequest", id: request._id },
    fromUser,
    formName: request.formTitle,
  });
};

/** 결과 알림: 신청자·대상 학생·회람자. */
const notifyResult = (academyId, request, fromUser, reason) => {
  const people = recipientsForFinalApprovalResult({
    respondent: request.requester,
    circulatees: request.approval?.circulation || [],
    excludeUserIds: [fromUser?.userId],
  });
  if (
    request.target?.userId &&
    request.target.userId !== fromUser?.userId &&
    !people.some((p) => p.userId === request.target.userId)
  ) {
    people.push({ user: request.target.user, userId: request.target.userId, userName: request.target.userName });
  }
  if (people.length === 0) return;
  notify({
    academyId,
    toUserList: people,
    notificationType: "altFormApprovalResult",
    category: "문서",
    title: requestTitle(
      request,
      request.approval?.overallStatus === "approved" ? "approved" : "rejected"
    ),
    description: reason || "",
    relatedEntity: { type: "docRequest", id: request._id },
    fromUser,
  });
};

/**
 * 신청을 만든다. 권한(신청 켜짐·양식 열람·대상 학생)은 컨트롤러가 먼저 본다.
 * @returns {Promise<{ ok: true, request: object } | { ok: false, status: number, message: string }>}
 */
export const submitDocRequest = async ({ academyId, form, studentReg, user, role, purpose, approval }) => {
  const field = issueApprovalField(form);
  const candidates = await loadDocApprovalCandidates(academyId, studentReg.school);
  const options = { approvalCandidates: candidates, circulationCandidates: candidates };
  const error = validateApprovalSubmit(field, approval || {}, options);
  if (error) return { ok: false, status: 400, message: error };
  const value = buildApprovalOnSubmit(field, approval || {}, options);
  if (!value.steps.length) {
    return { ok: false, status: 400, message: "결재자를 한 명 이상 정해 주세요." };
  }

  const request = await DocRequest(academyId).create({
    school: studentReg.school,
    form: form._id,
    formTitle: form.title,
    requester: { ...personOf(user), role },
    target: {
      registration: studentReg._id,
      user: studentReg.user,
      userId: studentReg.userId,
      userName: studentReg.userName,
      grade: studentReg.grade != null ? String(studentReg.grade) : undefined,
    },
    purpose: String(purpose || "").trim().slice(0, PURPOSE_MAX),
    approval: value,
    status: "pending",
  });
  notifyApprover(academyId, request, value.steps[0].approver, user);
  return { ok: true, request };
};

/**
 * 마지막 승인이 끝난 신청을 발급한다. 실패하면 「failed」로 두고 학교 관리자가 다시 발급할 수 있다.
 * @returns {Promise<object|null>} 발급본
 */
export const issueApprovedRequest = async ({ academyId, request, form, studentReg, issuedBy }) => {
  try {
    const issue = await issueDocument({
      academyId,
      form,
      studentReg,
      issuedBy,
      from: { kind: "request", request: request._id },
    });
    await DocRequest(academyId).updateOne(
      { _id: request._id },
      { $set: { status: "issued", issue: issue._id } }
    );
    request.status = "issued";
    request.issue = issue._id;
    return issue;
  } catch (err) {
    logger.error(`docRequest issue failed (${request._id}): ${err?.message || err}`);
    await DocRequest(academyId).updateOne({ _id: request._id }, { $set: { status: "failed" } });
    request.status = "failed";
    return null;
  }
};

/**
 * 현재 결재자의 승인·반려. 같은 신청을 두 사람이 동시에 누르지 못하게, 읽은 때의 결재 단계를 조건으로 바꾼다.
 * @returns {Promise<{ ok: true, request: object, issue?: object|null } | { ok: false, status: number, message: string }>}
 */
export const actOnDocRequest = async ({ academyId, request, form, studentReg, user, status, reason }) => {
  if (request.status !== "pending") {
    return { ok: false, status: 409, message: "이미 처리된 신청입니다." };
  }
  if (status === "rejected" && !String(reason || "").trim()) {
    return { ok: false, status: 400, message: "반려 사유를 적어 주세요." };
  }
  const field = issueApprovalField(form);
  const result = applyApprovalAction(
    request.approval,
    field,
    user.userId,
    status,
    String(reason || "").trim().slice(0, 500)
  );
  if (!result.ok) return { ok: false, status: 403, message: result.message };

  const nextStatus = result.value.overallStatus === "rejected" ? "rejected" : "pending";
  const updated = await DocRequest(academyId).findOneAndUpdate(
    {
      _id: request._id,
      status: "pending",
      "approval.currentStep": request.approval.currentStep,
      "approval.currentApproverUserId": user.userId,
    },
    { $set: { approval: result.value, status: nextStatus } },
    { new: true }
  );
  if (!updated) return { ok: false, status: 409, message: "다른 곳에서 먼저 처리되었습니다." };

  if (!result.finished) {
    notifyApprover(academyId, updated, result.nextApprover, user);
    return { ok: true, request: updated };
  }
  let issue = null;
  if (result.value.overallStatus === "approved") {
    issue = await issueApprovedRequest({ academyId, request: updated, form, studentReg, issuedBy: user });
  }
  notifyResult(academyId, updated, user, reason);
  return { ok: true, request: updated, issue };
};

/** 신청자가 결재 시작 전에 취소한다. */
export const cancelDocRequest = async ({ academyId, request, user }) => {
  if (request.requester?.userId !== user.userId) {
    return { ok: false, status: 403, message: "신청한 사람만 취소할 수 있습니다." };
  }
  if (request.status !== "pending" || approvalTouched(request.approval)) {
    return { ok: false, status: 409, message: "결재가 시작되어 취소할 수 없습니다." };
  }
  const updated = await DocRequest(academyId).findOneAndUpdate(
    { _id: request._id, status: "pending", updatedAt: request.updatedAt },
    { $set: { status: "cancelled", cancelledBy: personOf(user) } },
    { new: true }
  );
  if (!updated) return { ok: false, status: 409, message: "다른 곳에서 먼저 처리되었습니다." };
  return { ok: true, request: updated };
};

/** 목록에 보낼 모양. */
export const requestSummary = (request) => ({
  _id: request._id,
  form: request.form,
  formTitle: request.formTitle,
  requester: request.requester,
  target: request.target,
  purpose: request.purpose,
  approval: request.approval,
  status: request.status,
  issue: request.issue,
  createdAt: request.createdAt,
  updatedAt: request.updatedAt,
});

/** 이 사람이 결재할 차례인 신청 조건(결재 대기 목록·할 일 배지). */
export const myTurnQuery = (schoolId, userId) => ({
  school: schoolId,
  status: "pending",
  "approval.currentApproverUserId": userId,
});
