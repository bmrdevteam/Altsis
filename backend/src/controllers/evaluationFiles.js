/**
 * 수업 평가의 파일 칸. 파일은 양식 첨부(/files/form)와 달리 그 평가를 볼 수 있는 사람만 연다.
 */
import { createFormMulter } from "../_s3/formMulter.js";
import { signUrl, signUrlForView } from "../_s3/fileBucket.js";
import { logger } from "../log/logger.js";
import {
  FIELD_INVALID,
  FIELD_REQUIRED,
  INVALID_FILE_TYPE,
  LIMIT_FILE_SIZE,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { Enrollment } from "../models/index.js";
import { tryCommitUpload } from "../services/academyStorage.js";
import { canViewEvaluationItem, editableEvaluationItems } from "../services/evaluationAccess.js";
import { evaluationFileFolder, evaluationHasFile, isEvaluationFileKey } from "../services/evaluationFiles.js";
import { isObjectIdString } from "../services/enrollmentAccess.js";

const evaluationMulter = createFormMulter((req) => evaluationFileFolder(req.evaluationStudent));

const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE,
  INVALID_FILE_TYPE,
};

const receiveFile = (req) =>
  new Promise((resolve, reject) => {
    evaluationMulter.single("file")(req, {}, (err) => (err ? reject(err) : resolve(req.file)));
  });

/** 쓸 수 있는 파일 항목인지. 못 쓰면 { status, message } */
const fileItemProblem = async (user, enrollment, label) => {
  const writer = await editableEvaluationItems(user, enrollment);
  if (!writer.items) return writer;
  const item = writer.items.find((one) => one.label === label);
  if (!item) return { status: 403, message: PERMISSION_DENIED };
  return item.type === "file" ? null : { status: 400, message: FIELD_INVALID("label") };
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function CEvaluationFile API
 * @description 평가 파일 올리기. 평가에 넣는 것은 UEvaluation이 한다.
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"POST"} req.method
 * @param {"/enrollments/:_id/evaluation/files"} req.url
 * @param {string} req.query.label - 평가 항목 이름
 * @param {FormData} req.body - file
 *
 * @param {Object} res
 * @param {string} res.originalName
 * @param {string} res.key
 * @param {string} res.mimeType
 * @param {number} res.size
 */
export const uploadEvaluationFile = async (req, res) => {
  try {
    const { label } = req.query;
    if (typeof label !== "string" || !label) {
      return res.status(400).send({ message: FIELD_REQUIRED("label") });
    }
    if (!isObjectIdString(req.params._id)) {
      return res.status(400).send({ message: FIELD_INVALID("_id") });
    }
    const enrollment = await Enrollment(req.user.academyId).findById(req.params._id);
    if (!enrollment) {
      return res.status(404).send({ message: __NOT_FOUND("enrollment") });
    }
    const problem = await fileItemProblem(req.user, enrollment, label);
    if (problem) return res.status(problem.status).send({ message: problem.message });

    req.evaluationStudent = enrollment.student;
    const file = await receiveFile(req);
    if (!file) return res.status(400).send({ message: FIELD_REQUIRED("file") });
    if (!(await tryCommitUpload(res, req.user.academyId, file))) return;

    return res.status(200).send({
      originalName: file.originalname,
      key: req.tmp.key,
      mimeType: file.mimetype,
      size: file.size,
    });
  } catch (err) {
    if (UPLOAD_ERRORS[err.code]) return res.status(409).send({ message: UPLOAD_ERRORS[err.code] });
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.EnrollmentAPI
 * @function RSignedUrlEvaluationFile API
 * @description 평가 파일의 짧은 열람 주소. 그 평가 항목을 볼 수 있는 사람만 받는다.
 * @version 1.0.0
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/enrollments/:_id/evaluation/files/signed"} req.url
 * @param {string} req.query.label - 평가 항목 이름
 * @param {string} req.query.key
 * @param {string} req.query.fileName
 * @param {string} [req.query.view] - "true"이면 화면에서 바로 여는 주소
 *
 * @param {Object} res
 * @param {string} res.preSignedUrl
 */
export const signEvaluationFile = async (req, res) => {
  try {
    const { label, key, fileName, view } = req.query;
    for (const [name, value] of Object.entries({ label, key, fileName })) {
      if (typeof value !== "string" || !value) {
        return res.status(400).send({ message: FIELD_REQUIRED(name) });
      }
    }
    if (!isObjectIdString(req.params._id)) {
      return res.status(400).send({ message: FIELD_INVALID("_id") });
    }
    const enrollment = await Enrollment(req.user.academyId).findById(req.params._id);
    if (!enrollment) {
      return res.status(404).send({ message: __NOT_FOUND("enrollment") });
    }
    if (!isEvaluationFileKey(req.user.academyId, enrollment.student, key)) {
      return res.status(400).send({ message: FIELD_INVALID("key") });
    }

    // 저장된 파일은 그 항목을 볼 수 있는 사람이, 방금 올려 아직 저장되지 않은 파일은 그 항목을 쓰는 사람이 연다.
    const allowed = evaluationHasFile(enrollment.evaluation, label, key)
      ? await canViewEvaluationItem(req.user, enrollment, label)
      : !(await fileItemProblem(req.user, enrollment, label));
    if (!allowed) return res.status(403).send({ message: PERMISSION_DENIED });

    if (view === "true") {
      return res.status(200).send({ preSignedUrl: signUrlForView(key, 300) });
    }
    return res.status(200).send({ preSignedUrl: signUrl(key, fileName, 60).preSignedUrl });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
