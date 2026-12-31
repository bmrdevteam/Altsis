/**
 * DocRequestAPI namespace — 문서 발급 신청과 결재
 * @namespace APIs.DocRequestAPI
 *
 * GET  /doc-requests/candidates?school          결재·회람자로 고를 수 있는 사람
 * GET  /doc-requests?view=mine|todo|registration 내 신청 / 내가 결재할 신청 / 학생 한 명의 신청(교직원)
 * GET  /doc-requests/:_id                       신청 하나(당사자와 학교 관리자). 알림에서 그 문서를 열 때 쓴다
 * POST /doc-requests                            신청 { form, registration, purpose, approval, filled }
 * PUT  /doc-requests/:_id/approval              승인·반려 { status, reason } → 마지막 승인이면 발급
 * PUT  /doc-requests/:_id/cancel                신청자가 결재 시작 전 취소
 * POST /doc-requests/:_id/issue                 발급이 실패한 신청을 다시 발급(학교 관리자)
 */
import { logger } from "../log/logger.js";
import { DocRequest, Form } from "../models/index.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { findSchoolMembership, isSchoolManager } from "../utils/schoolManager.js";
import { docViewerFacts } from "../services/docData.js";
import { canViewForm, issueSettings } from "../services/printForms.js";
import { isId, isStaff, loadPrintForm, loadStudentReg } from "../services/docAccess.js";
import {
  actOnDocRequest,
  cancelDocRequest,
  isDocRequestParty,
  issueApprovedRequest,
  issueBlockedBy,
  loadDocApprovalCandidates,
  requestSummary,
  submitDocRequest,
} from "../services/docRequests.js";
import { myTurnQuery } from "../services/docApprovalTodos.js";
import { fail, bodyOf } from "../messages/sentences.js";
import { requestTimeZone } from "../services/academyTimeZone.js";

const LIST_LIMIT = 100;
const serverFail = (res, err) => {
  logger.error(err?.message || String(err));
  return fail(res, 500, "serverError");
};
const deny = (res) => res.status(403).send({ message: PERMISSION_DENIED });

/** @memberof APIs.DocRequestAPI @function RDocRequestCandidates API */
export const findCandidates = async (req, res) => {
  try {
    const schoolId = req.query.school;
    if (!isId(schoolId)) return res.status(400).send({ message: FIELD_INVALID("school") });
    if (!isSchoolManager(req.user, schoolId) && !findSchoolMembership(req.user, schoolId)) {
      return deny(res);
    }
    const candidates = await loadDocApprovalCandidates(req.user.academyId, schoolId);
    return res.status(200).send({
      candidates: [...candidates.values()].map(({ user, userId, userName }) => ({ user, userId, userName })),
    });
  } catch (err) {
    return serverFail(res, err);
  }
};

/** @memberof APIs.DocRequestAPI @function RDocRequests API */
export const find = async (req, res) => {
  try {
    const { academyId, userId, _id } = req.user;
    const view = String(req.query.view || "mine");
    let query;
    if (view === "todo") {
      if (!isId(req.query.school)) return res.status(400).send({ message: FIELD_INVALID("school") });
      query = myTurnQuery(req.query.school, userId);
    } else if (view === "registration") {
      const studentReg = await loadStudentReg(academyId, req.query.registration);
      if (!studentReg) return res.status(404).send({ message: __NOT_FOUND("registration") });
      const facts = await docViewerFacts(academyId, req.user, studentReg);
      if (!facts) return deny(res);
      query = { school: studentReg.school, "target.user": studentReg.user };
    } else {
      query = { $or: [{ "requester.userId": userId }, { "target.user": _id }] };
      if (isId(req.query.school)) query.school = req.query.school;
    }
    const requests = await DocRequest(academyId)
      .find(query)
      .sort({ createdAt: -1 })
      .limit(LIST_LIMIT)
      .lean();
    return res.status(200).send({ requests: requests.map(requestSummary) });
  } catch (err) {
    return serverFail(res, err);
  }
};

/**
 * @memberof APIs.DocRequestAPI
 * @function CDocRequest API
 * @description 학생은 자기 문서를, 교사·관리자는 그 학기 학생 문서를 신청한다. 양식의 「신청」이 켜져 있어야 한다.
 */
export const create = async (req, res) => {
  try {
    const { academyId } = req.user;
    for (const field of ["form", "registration"]) {
      if (!req.body?.[field]) return res.status(400).send({ message: FIELD_REQUIRED(field) });
    }
    const [form, studentReg] = await Promise.all([
      loadPrintForm(academyId, String(req.body.form)),
      loadStudentReg(academyId, String(req.body.registration)),
    ]);
    if (!form || form.archived) return res.status(404).send({ message: __NOT_FOUND("form") });
    if (!studentReg) return res.status(404).send({ message: __NOT_FOUND("registration") });
    if (!issueSettings(form).request) {
      return fail(res, 403, "formNoRequests");
    }
    const facts = await docViewerFacts(academyId, req.user, studentReg);
    if (!facts || !(await canViewForm(academyId, req.user, form))) return deny(res);
    // 학부모는 자녀의 문서를 보기만 한다. 신청은 학생 본인과 교직원이 한다(#2363).
    if (!isStaff(facts) && !facts.self) return deny(res);

    const result = await submitDocRequest({
      academyId,
      form,
      studentReg,
      user: req.user,
      role: isStaff(facts) ? (facts.manager ? "manager" : "teacher") : "student",
      purpose: req.body.purpose,
      approval: req.body.approval,
      // 입력 칸은 교직원 화면에서만 열린다. 학생이 보낸 값은 문서에 넣지 않는다.
      filled: isStaff(facts) ? req.body.filled : undefined,
    });
    if (!result.ok) return res.status(result.status).send(bodyOf(result));
    return res.status(200).send({ request: requestSummary(result.request) });
  } catch (err) {
    return serverFail(res, err);
  }
};

const loadRequest = async (req, res) => {
  if (!isId(req.params._id)) {
    res.status(400).send({ message: FIELD_INVALID("_id") });
    return null;
  }
  const request = await DocRequest(req.user.academyId).findById(req.params._id).lean();
  if (!request) {
    res.status(404).send({ message: __NOT_FOUND("request") });
    return null;
  }
  return request;
};

/** @memberof APIs.DocRequestAPI @function RDocRequest API */
export const findOne = async (req, res) => {
  try {
    const request = await loadRequest(req, res);
    if (!request) return undefined;
    if (!isDocRequestParty(request, req.user) && !isSchoolManager(req.user, request.school)) return deny(res);
    return res.status(200).send({ request: requestSummary(request) });
  } catch (err) {
    return serverFail(res, err);
  }
};

/** 결재·발급에 쓰는 양식(data 포함)과 학생 등록. */
const loadIssueInputs = async (academyId, request) => {
  const [form, studentReg] = await Promise.all([
    Form(academyId).findById(request.form).lean(),
    loadStudentReg(academyId, String(request.target.registration)),
  ]);
  return { form, studentReg };
};

/** @memberof APIs.DocRequestAPI @function UDocRequestApproval API */
export const act = async (req, res) => {
  try {
    const request = await loadRequest(req, res);
    if (!request) return undefined;
    const status = req.body?.status;
    if (status !== "approved" && status !== "rejected") {
      return res.status(400).send({ message: FIELD_INVALID("status") });
    }
    const { form, studentReg } = await loadIssueInputs(req.user.academyId, request);
    if (!form || !studentReg) return res.status(404).send({ message: __NOT_FOUND("form") });
    const result = await actOnDocRequest({
      academyId: req.user.academyId,
      request,
      form,
      studentReg,
      user: req.user,
      status,
      reason: req.body?.reason,
      zone: await requestTimeZone(req),
    });
    if (!result.ok) return res.status(result.status).send(bodyOf(result));
    return res.status(200).send({
      request: requestSummary(result.request),
      issued: Boolean(result.issue),
    });
  } catch (err) {
    return serverFail(res, err);
  }
};

/** @memberof APIs.DocRequestAPI @function UDocRequestCancel API */
export const cancel = async (req, res) => {
  try {
    const request = await loadRequest(req, res);
    if (!request) return undefined;
    const result = await cancelDocRequest({ academyId: req.user.academyId, request, user: req.user });
    if (!result.ok) return res.status(result.status).send(bodyOf(result));
    return res.status(200).send({ request: requestSummary(result.request) });
  } catch (err) {
    return serverFail(res, err);
  }
};

/** @memberof APIs.DocRequestAPI @function CDocRequestIssue API — 발급이 실패한 신청만, 학교 관리자. */
export const retryIssue = async (req, res) => {
  try {
    const request = await loadRequest(req, res);
    if (!request) return undefined;
    if (!isSchoolManager(req.user, request.school)) return deny(res);
    if (request.status !== "failed") {
      return fail(res, 409, "notReissuable");
    }
    const { form, studentReg } = await loadIssueInputs(req.user.academyId, request);
    if (!form || !studentReg) return res.status(404).send({ message: __NOT_FOUND("form") });
    const blocked = await issueBlockedBy({ academyId: req.user.academyId, form, studentReg });
    if (blocked) return res.status(blocked.status).send(bodyOf(blocked));
    const issue = await issueApprovedRequest({
      academyId: req.user.academyId,
      request,
      form,
      studentReg,
      issuedBy: req.user,
      zone: await requestTimeZone(req),
    });
    if (!issue) return fail(res, 500, "issueFailed");
    return res.status(200).send({ request: requestSummary(request) });
  } catch (err) {
    return serverFail(res, err);
  }
};
