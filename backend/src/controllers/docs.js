/**
 * DocsAPI namespace — 문서 자료와 발급본
 * @namespace APIs.DocsAPI
 *
 * GET  /docs/data?form&registration | ?request     실시간 자료(보는 사람 권한) / 결재할 신청 미리 보기(양식 기준)
 * GET  /doc-issues?registration[&form]               발급본 목록
 * GET  /doc-issues/:_id                               발급본 하나(양식·자료 포함)
 * GET  /doc-issues/:_id/file?key                      발급본 사진의 서명 주소
 * POST /doc-issues                                    바로 발급 { form, registrations[], filled }
 * POST /doc-issues/:_id/reissue                       새 판 발급
 * PUT  /doc-issues/:_id/revoke                        취소 { reason } (학교 관리자)
 */
import { logger } from "../log/logger.js";
import { DocIssue, DocRequest, Form } from "../models/index.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { signUrlForView } from "../_s3/fileBucket.js";
import { assembleDocData, docViewerFacts, readDocSourceAt } from "../services/docData.js";
import { draftIssueInfo } from "../services/docIssueInfo.js";
import { issueDocument, issueSummary, reissueDocument } from "../services/docIssue.js";
import { canViewForm, canViewIssuesOf, issueSettings, studentCanViewLive } from "../services/printForms.js";
import {
  factsForTarget,
  isId,
  isRequestApprover,
  isStaff,
  loadPrintForm,
  loadStudentReg,
} from "../services/docAccess.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";
import { requestTimeZone } from "../services/academyTimeZone.js";

const MAX_DIRECT = 50;
const serverFail = (res, err) => {
  logger.error(err?.message || String(err));
  return fail(res, 500, "serverError");
};

/** 발급하지 못한 까닭(서명 없음 등)이 있으면 그 문장으로, 아니면 서버 오류로 답한다. */
const issueFail = (res, err) => (err?.status && err.code ? res.status(err.status).send(bodyOf(err)) : serverFail(res, err));

/** 아직 발급하지 않은 문서의 자료: 오늘 날짜와 학교 이름을 더한다. 번호와 서명은 발급해야 생긴다. */
const draftData = async (req, { dbData, school }) => ({
  ...dbData,
  [school.schoolId]: { ...dbData[school.schoolId], issue: draftIssueInfo({ zone: await requestTimeZone(req), schoolName: school.schoolName }) },
});

/** 결재할 신청의 문서 미리 보기: 결재선에 든 사람이면 발급될 모양(양식 항목 모두)을 본다. */
const requestPreview = async (req, res) => {
  const { academyId } = req.user;
  if (!isId(req.query.request)) return res.status(400).send({ message: FIELD_INVALID("request") });
  const request = await DocRequest(academyId).findById(req.query.request).lean();
  if (!request) return res.status(404).send({ message: __NOT_FOUND("request") });
  if (!isRequestApprover(request, req.user.userId)) {
    return res.status(403).send({ message: PERMISSION_DENIED });
  }
  const studentReg = await loadStudentReg(academyId, String(request.target.registration));
  if (!studentReg) return res.status(404).send({ message: __NOT_FOUND("registration") });
  const [assembled, form] = await Promise.all([
    assembleDocData(academyId, studentReg, { kind: "form" }),
    Form(academyId).findById(request.form).select("title data").lean(),
  ]);
  if (!assembled || !form) return res.status(404).send({ message: __NOT_FOUND("form") });
  // 결재자가 양식 열람 권한이 없어도 결재할 문서는 볼 수 있게 양식도 함께 보낸다.
  return res.status(200).send({ dbData: await draftData(req, assembled), form: { title: form.title, data: form.data || [] }, filled: request.filled || {} });
};

/**
 * @memberof APIs.DocsAPI
 * @function RDocData API
 * @description 문서 실시간 자료. 학생 본인은 양식의 보기 설정이 「발급본만」이면 볼 수 없다.
 */
export const findData = async (req, res) => {
  try {
    if (req.query.request) return await requestPreview(req, res);
    const { academyId } = req.user;
    for (const field of ["form", "registration"]) {
      if (!req.query[field]) return res.status(400).send({ message: FIELD_REQUIRED(field) });
    }
    const [form, studentReg] = await Promise.all([
      loadPrintForm(academyId, req.query.form),
      loadStudentReg(academyId, req.query.registration),
    ]);
    if (!form) return res.status(404).send({ message: __NOT_FOUND("form") });
    if (!studentReg) return res.status(404).send({ message: __NOT_FOUND("registration") });
    const facts = await docViewerFacts(academyId, req.user, studentReg);
    if (!facts || !(await canViewForm(academyId, req.user, form))) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    if (!isStaff(facts) && !studentCanViewLive(form)) {
      return res.status(403).send({ message: PERMISSION_DENIED, description: "ISSUED_ONLY" });
    }
    const assembled = await assembleDocData(academyId, studentReg, { kind: "viewer", facts });
    if (!assembled) return res.status(404).send({ message: __NOT_FOUND("school") });
    return res.status(200).send({ dbData: await draftData(req, assembled) });
  } catch (err) {
    return serverFail(res, err);
  }
};

/**
 * @memberof APIs.DocsAPI
 * @function RDocIssues API
 * @description 학생 한 명의 발급본 목록. 최신 판이 발급 뒤 원천 자료가 바뀌었으면 changed.
 */
export const findIssues = async (req, res) => {
  try {
    const { academyId } = req.user;
    const studentReg = await loadStudentReg(academyId, req.query.registration);
    if (!studentReg) return res.status(404).send({ message: __NOT_FOUND("registration") });
    const facts = await docViewerFacts(academyId, req.user, studentReg);
    if (!facts) return res.status(403).send({ message: PERMISSION_DENIED });

    const query = { "target.user": studentReg.user, school: studentReg.school };
    if (req.query.form) {
      if (!isId(req.query.form)) return res.status(400).send({ message: FIELD_INVALID("form") });
      query.form = req.query.form;
    }
    // 목록에는 본문(render, 암호화)을 싣지 않는다. lean은 암호문을 풀지 않으므로 암호문 칸도 뺀다.
    const found = await DocIssue(academyId)
      .find(query)
      .select("-_ct -_ac")
      .sort({ issuedAt: -1 })
      .limit(200)
      .lean();
    const forms = await Form(academyId)
      .find({ _id: { $in: found.map((issue) => issue.form) } })
      .select("school permissionView")
      .lean();
    const formOf = new Map(forms.map((form) => [String(form._id), form]));
    const issues = found.filter((issue) => canViewIssuesOf(formOf.get(String(issue.form)), req.user, facts));
    const sourceAt = issues.some((issue) => issue.status === "issued")
      ? await readDocSourceAt(academyId, studentReg)
      : null;
    return res.status(200).send({
      issues: issues.map((issue) =>
        issueSummary(issue, {
          changed:
            issue.status === "issued" &&
            Boolean(sourceAt && issue.sourceAt && new Date(sourceAt) > new Date(issue.sourceAt)),
        })
      ),
    });
  } catch (err) {
    return serverFail(res, err);
  }
};

const loadIssueWithAccess = async (req, res, { full = false } = {}) => {
  const { academyId } = req.user;
  if (!isId(req.params._id)) {
    res.status(400).send({ message: FIELD_INVALID("_id") });
    return null;
  }
  const query = DocIssue(academyId).findById(req.params._id);
  const issue = full ? await query : await query.select("-_ct -_ac").lean();
  if (!issue) {
    res.status(404).send({ message: __NOT_FOUND("issue") });
    return null;
  }
  const facts = await factsForTarget(academyId, req.user, issue.target, issue.school);
  const form = facts?.parent ? await Form(academyId).findById(issue.form).select("school permissionView").lean() : null;
  if (!canViewIssuesOf(form, req.user, facts)) {
    res.status(403).send({ message: PERMISSION_DENIED });
    return null;
  }
  return { issue, facts };
};

/** @memberof APIs.DocsAPI @function RDocIssue API */
export const findIssue = async (req, res) => {
  try {
    const loaded = await loadIssueWithAccess(req, res, { full: true });
    if (!loaded) return undefined;
    const { issue } = loaded;
    return res.status(200).send({ issue: issueSummary(issue), render: issue.render || {} });
  } catch (err) {
    return serverFail(res, err);
  }
};

/** @memberof APIs.DocsAPI @function RDocIssueFile API — 발급본에 떠 둔 이 학원의 파일만 서명한다(사본을 못 뜬 것은 원본 기록 파일). */
export const signIssueFile = async (req, res) => {
  try {
    const loaded = await loadIssueWithAccess(req, res);
    if (!loaded) return undefined;
    const key = String(req.query.key || "");
    const ours = ["docissue", "archive"].some((folder) => isAcademyFileKey(req.user.academyId, folder, key));
    if (!ours || !(loaded.issue.files || []).some((file) => file.key === key)) {
      return res.status(404).send({ message: __NOT_FOUND("file") });
    }
    return res.status(200).send({ preSignedUrl: signUrlForView(key) });
  } catch (err) {
    return serverFail(res, err);
  }
};

/**
 * @memberof APIs.DocsAPI
 * @function CDocIssue API
 * @description 바로 발급. 양식의 「바로 발급」이 켜져 있고, 학생마다 학교 관리자이거나 그 학기 교사여야 한다.
 */
export const createIssues = async (req, res) => {
  try {
    const { academyId } = req.user;
    const regIds = Array.isArray(req.body?.registrations) ? req.body.registrations : [];
    if (regIds.length === 0) return res.status(400).send({ message: FIELD_REQUIRED("registrations") });
    if (regIds.length > MAX_DIRECT) {
      return fail(res, 400, "issueDirectMax", { n: MAX_DIRECT });
    }
    const form = await loadPrintForm(academyId, req.body?.form, { withData: true });
    if (!form || form.archived) return res.status(404).send({ message: __NOT_FOUND("form") });
    if (!issueSettings(form).direct) {
      return fail(res, 403, "directIssueOff");
    }
    if (!(await canViewForm(academyId, req.user, form))) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    // 권한을 모두 먼저 본다. 일부만 발급되고 멈추지 않게.
    const regs = [];
    for (const rid of regIds) {
      const studentReg = await loadStudentReg(academyId, rid);
      if (!studentReg) return res.status(404).send({ message: __NOT_FOUND("registration") });
      if (!isStaff(await docViewerFacts(academyId, req.user, studentReg))) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
      regs.push(studentReg);
    }
    const issues = [];
    for (const studentReg of regs) {
      const issue = await issueDocument({
        zone: await requestTimeZone(req),
        academyId,
        form,
        studentReg,
        issuedBy: req.user,
        from: { kind: "direct" },
        filled: regs.length === 1 ? req.body?.filled : undefined,
      });
      issues.push(issueSummary(issue));
    }
    return res.status(200).send({ issues });
  } catch (err) {
    return issueFail(res, err);
  }
};

/** @memberof APIs.DocsAPI @function CDocReissue API — 같은 학생·양식의 새 판. */
export const reissue = async (req, res) => {
  try {
    const loaded = await loadIssueWithAccess(req, res, { full: true });
    if (!loaded) return undefined;
    const { issue, facts } = loaded;
    const { academyId } = req.user;
    const form = await Form(academyId).findById(issue.form).lean();
    if (!form || form.archived) return res.status(404).send({ message: __NOT_FOUND("form") });
    const allowed = facts.manager || (facts.teacher && issueSettings(form).direct);
    if (!allowed || !facts.studentReg) return res.status(403).send({ message: PERMISSION_DENIED });
    const next = await reissueDocument({
      issue,
      zone: await requestTimeZone(req),
      academyId,
      form,
      studentReg: facts.studentReg,
      issuedBy: req.user,
    });
    return res.status(200).send({ issue: issueSummary(next) });
  } catch (err) {
    return issueFail(res, err);
  }
};

/** @memberof APIs.DocsAPI @function UDocIssueRevoke API — 학교 관리자만, 사유 필수. */
export const revoke = async (req, res) => {
  try {
    const reason = String(req.body?.reason || "").trim().slice(0, 500);
    if (!reason) return res.status(400).send({ message: FIELD_REQUIRED("reason") });
    const loaded = await loadIssueWithAccess(req, res);
    if (!loaded) return undefined;
    if (!loaded.facts.manager) return res.status(403).send({ message: PERMISSION_DENIED });
    const updated = await DocIssue(req.user.academyId).findOneAndUpdate(
      { _id: loaded.issue._id, status: { $ne: "revoked" } },
      {
        $set: {
          status: "revoked",
          reason,
          revokedAt: new Date(),
          revokedBy: { user: req.user._id, userId: req.user.userId, userName: req.user.userName },
        },
      },
      { new: true, projection: { _ct: 0, _ac: 0 } }
    ).lean();
    if (!updated) return fail(res, 409, "issueAlreadyCanceled");
    return res.status(200).send({ issue: issueSummary(updated) });
  } catch (err) {
    return serverFail(res, err);
  }
};
