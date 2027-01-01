/**
 * 문서 발급 신청과 결재.
 *
 * 결재선은 양식마다(Form.issue.approvalLine) 정하고, 결재 값은 보드 결재 칸과 같은 v2 꼴이다.
 * 그래서 만들기·검사·승인·반려는 utils/approvalLine.js 함수를 그대로 쓴다. 보드에 묶인 것은 결재자 후보뿐이라
 * 후보만 학교에서 모은다(그 학교 이번 학기 교사와 학교 관리자). 마지막 승인 때 services/docIssue.js로 발급한다.
 */
import { logger } from "../log/logger.js";
import { DocRequest, Notification, Registration, User } from "../models/index.js";
import {
  applyApprovalAction,
  buildApprovalOnSubmit,
  recipientsForFinalApprovalResult,
  validateApprovalSubmit,
} from "../utils/approvalLine.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { candidateMap } from "./workflowCandidates.js";
import { issueApprovalField } from "./printForms.js";
import { assertIssuable, issueDocument, sanitizeFilled } from "./docIssue.js";
import { notifyNotificationsChecked, sendAutoNotification } from "./notifications.js";
import { notices } from "../notices/catalog.js";
import { sentence, bodyOf } from "../messages/sentences.js";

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

/** 알림 실패(동기 예외 포함)는 결재·발급 결과를 바꾸지 않는다. */
const notify = (args) =>
  Promise.resolve()
    .then(() => sendAutoNotification(args))
    .catch((err) => logger.warn(`docRequest notification failed: ${err?.message || err}`));

const personOf = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

/** 결재 요청 알림(첫 결재자·다음 결재자). */
const notifyApprover = (academyId, request, approver, fromUser) => {
  if (!approver?.userId) return;
  notify({
    academyId,
    toUserList: [approver],
    notificationType: "altFormApprovalRequest",
    schoolId: request.school,
    ...notices.docApprovalRequested({
      targetName: request.target?.userName,
      formTitle: request.formTitle,
      purpose: request.purpose,
    }),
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
    schoolId: request.school,
    ...notices.docResult({
      formTitle: request.formTitle,
      approved: request.approval?.overallStatus === "approved",
      reason,
    }),
    relatedEntity: { type: "docRequest", id: request._id },
    fromUser,
  });
};

/**
 * 신청을 만든다. 권한(신청 켜짐·양식 열람·대상 학생)은 컨트롤러가 먼저 본다.
 * @returns {Promise<{ ok: true, request: object } | { ok: false, status: number, message: string }>}
 */
export const submitDocRequest = async ({ academyId, form, studentReg, user, role, purpose, approval, filled }) => {
  const field = issueApprovalField(form);
  const candidates = await loadDocApprovalCandidates(academyId, studentReg.school);
  const options = { approvalCandidates: candidates, circulationCandidates: candidates };
  const error = validateApprovalSubmit(field, approval || {}, options);
  if (error) return { ok: false, status: 400, ...error };
  const value = buildApprovalOnSubmit(field, approval || {}, options);
  if (!value.steps.length) {
    return { ok: false, status: 400, ...sentence("approverRequired") };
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
    filled: sanitizeFilled(filled),
    approval: value,
    status: "pending",
  });
  notifyApprover(academyId, request, value.steps[0].approver, user);
  return { ok: true, request };
};

/** 발급을 막는 까닭(등록되지 않은 서명)이 있으면 그 답, 없으면 null. */
export const issueBlockedBy = async (inputs) => {
  try {
    await assertIssuable(inputs);
    return null;
  } catch (err) {
    if (!err?.status) throw err;
    return { ok: false, status: err.status, ...bodyOf(err) };
  }
};

/**
 * 마지막 승인이 끝난 신청을 발급한다. 실패하면 「failed」로 두고 학교 관리자가 다시 발급할 수 있다.
 * @returns {Promise<object|null>} 발급본
 */
export const issueApprovedRequest = async ({ academyId, request, form, studentReg, issuedBy, zone }) => {
  try {
    const issue = await issueDocument({
      zone,
      academyId,
      form,
      studentReg,
      issuedBy,
      from: { kind: "request", request: request._id },
      filled: request.filled,
    });
    await DocRequest(academyId).updateOne(
      { _id: request._id },
      { $set: { status: "issued", issue: issue._id }, $unset: { filled: 1 } }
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
 * zone은 학교 시간대(마지막 승인으로 발급할 때 발급번호의 연도).
 * @returns {Promise<{ ok: true, request: object, issue?: object|null } | { ok: false, status: number, message: string }>}
 */
export const actOnDocRequest = async ({ academyId, request, form, studentReg, user, status, reason, zone }) => {
  if (request.status !== "pending") {
    return { ok: false, status: 409, ...sentence("requestAlreadyHandled") };
  }
  const field = issueApprovalField(form);
  const result = applyApprovalAction(
    request.approval,
    field,
    user.userId,
    status,
    String(reason || "").trim().slice(0, 500)
  );
  if (!result.ok) return { ok: false, status: result.status || 403, ...bodyOf(result) };
  if (result.finished && result.value.overallStatus === "approved") {
    const blocked = await issueBlockedBy({ academyId, form, studentReg });
    if (blocked) return blocked;
  }

  const nextStatus = result.value.overallStatus === "rejected" ? "rejected" : "pending";
  const updated = await DocRequest(academyId).findOneAndUpdate(
    {
      _id: request._id,
      status: "pending",
      "approval.currentStep": request.approval.currentStep,
      "approval.currentApproverUserId": user.userId,
    },
    { $set: { approval: result.value, status: nextStatus }, ...(nextStatus === "rejected" ? { $unset: { filled: 1 } } : {}) },
    { new: true }
  );
  if (!updated) return { ok: false, status: 409, ...sentence("handledElsewhere") };
  await withdrawApproverNotice(academyId, updated, user.userId);

  if (!result.finished) {
    notifyApprover(academyId, updated, result.nextApprover, user);
    return { ok: true, request: updated };
  }
  let issue = null;
  if (result.value.overallStatus === "approved") {
    issue = await issueApprovedRequest({ academyId, request: updated, form, studentReg, issuedBy: user, zone });
  }
  notifyResult(academyId, updated, user, reason);
  return { ok: true, request: updated, issue };
};

/**
 * 할 일이 끝난 「결재 요청」 알림 가운데 읽지 않은 것을 거둔다(#2368: 눌러도 결재할 것이 없었다). 실패해도 취소·결재는 그대로다.
 * 취소하면 모두, 결재하면 그 결재자(approverId)의 것만 거둔다.
 */
const withdrawApproverNotice = async (academyId, request, approverId) => {
  try {
    const unread = {
      type: "received",
      notificationType: "altFormApprovalRequest",
      "relatedEntity.type": "docRequest",
      "relatedEntity.id": request._id,
      checked: false,
      ...(approverId && { userId: approverId }),
    };
    const people = await Notification(academyId).find(unread).select("userId").lean();
    if (!people.length) return;
    await Notification(academyId).deleteMany(unread);
    for (const { userId } of people) notifyNotificationsChecked({ academyId, userId });
  } catch (err) {
    logger.warn(`docRequest notice withdraw failed: ${err?.message || err}`);
  }
};

/** 신청의 당사자(신청자·대상 학생·결재자·회람자)인지. 알림으로 들어온 사람이 어느 문서인지 읽을 때 본다. */
export const isDocRequestParty = (request, user) =>
  request.requester?.userId === user.userId ||
  String(request.target?.user || "") === String(user._id) ||
  [...(request.approval?.steps || []).map((step) => step?.approver), ...(request.approval?.circulation || [])].some(
    (person) => person?.userId === user.userId
  );

/** 신청자가 결재 시작 전에 취소한다. */
export const cancelDocRequest = async ({ academyId, request, user }) => {
  if (request.requester?.userId !== user.userId) {
    return { ok: false, status: 403, ...sentence("onlyRequesterCanCancel") };
  }
  if (request.status !== "pending" || approvalTouched(request.approval)) {
    return { ok: false, status: 409, ...sentence("approvalStartedNoCancel") };
  }
  const updated = await DocRequest(academyId).findOneAndUpdate(
    { _id: request._id, status: "pending", updatedAt: request.updatedAt },
    { $set: { status: "cancelled", cancelledBy: personOf(user) }, $unset: { filled: 1 } },
    { new: true }
  );
  if (!updated) return { ok: false, status: 409, ...sentence("handledElsewhere") };
  await withdrawApproverNotice(academyId, updated);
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
