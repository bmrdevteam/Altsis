/**
 * 문서 발급본을 만든다. 신청의 마지막 승인, 교사·관리자의 바로 발급, 재발급이 모두 issueDocument 하나를 쓴다.
 *
 * 발급본에는 발급 때의 양식(title·data)과 자료(services/docData.js, 양식 항목 모두)를 함께 저장한다.
 * 자료 안의 사진·파일은 발급본 전용 사본을 떠 두어, 원본 기록의 파일이 바뀌거나 지워져도 발급본은 그대로 열린다.
 * 날짜·문서번호·서명은 자료의 「발급 정보」 갈래(services/docIssueInfo.js)로 함께 저장한다.
 */
import path from "path";
import mongoose from "mongoose";
import _ from "lodash";
import { logger } from "../log/logger.js";
import { DocIssue, School } from "../models/index.js";
import { fileBucket, fileS3 } from "../_s3/fileBucket.js";
import { assembleDocData } from "./docData.js";
import { archiveFileRefs } from "../utils/docData.js";
import { isArchiveFileKey } from "./archiveFileKey.js";
import { issuedInfo } from "./docIssueInfo.js";
import { takeDocNo } from "./docNumber.js";
import { copySigns, loadSetting, signsForForm } from "./docSigns.js";

const FILLED_MAX_KEYS = 300;
const FILLED_MAX_VALUE = 4000;
const FILLED_MAX_KEY = 120;

const shortText = (value) => String(value).slice(0, FILLED_MAX_VALUE);
const FILLED_FILES = 20;

/** 입력 칸 하나의 값: 글(선택 포함), 체크박스({ label }), 파일 칸(파일 목록). 그 밖의 꼴은 undefined. */
const filledValue = (value) => {
  if (typeof value === "string" || typeof value === "number") return shortText(value);
  if (Array.isArray(value)) {
    const files = value
      .filter((file) => typeof file?.key === "string" && typeof file?.originalName === "string")
      .slice(0, FILLED_FILES)
      .map(({ key, originalName, mimeType }) => ({ key: shortText(key), originalName: shortText(originalName), ...(typeof mimeType === "string" ? { mimeType: shortText(mimeType) } : {}) }));
    return files.length ? files : undefined;
  }
  return typeof value?.label === "string" ? { label: shortText(value.label) } : undefined;
};

/**
 * 발급할 때 화면의 입력 칸(양식의 입력 블록과 표의 칸)에 적은 값. 화면이 내는 꼴만, 크기를 제한해 받는다.
 * @param {unknown} raw
 * @returns {Record<string, string | { label: string } | object[]>}
 */
export const sanitizeFilled = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw).slice(0, FILLED_MAX_KEYS)) {
    if (typeof key !== "string" || !key || key.length > FILLED_MAX_KEY) continue;
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    const clean = filledValue(value);
    if (clean !== undefined) out[key] = clean;
  }
  return out;
};

/** 발급본 전용 파일 키. 원본 파일 이름의 확장자만 이어 받는다. */
export const issueFileKey = (academyId, issueId, sourceKey, index) => {
  const ext = path.extname(String(sourceKey || "")).replace(/[^.a-zA-Z0-9]/g, "").slice(0, 10);
  return `${academyId}/docissue/${issueId}/${index}${ext}`;
};

const defaultCopy = async (source, target) =>
  fileS3
    .copyObject({
      Bucket: fileBucket,
      CopySource: encodeURI(`${fileBucket}/${source}`),
      Key: target,
      ACL: "private",
    })
    .promise();

/**
 * 자료 안의 파일을 발급본 사본으로 바꾼다. 사본을 못 뜨면 원본 키를 그대로 두고 기록한다
 * (발급 자체는 막지 않는다. 그 파일만 원본이 지워지면 열리지 않는다).
 * 이 학원의 기록 파일이 아닌 키는 사본도 뜨지 않고 발급본 파일로도 적지 않는다.
 * @returns {Promise<{ archive: object, files: object[] }>}
 */
export const copyIssueFiles = async ({ academyId, issueId, archive, formArchive, copy = defaultCopy }) => {
  const refs = archiveFileRefs(archive, formArchive).filter((ref) => isArchiveFileKey(academyId, ref.key));
  if (refs.length === 0) return { archive, files: [] };
  const next = _.cloneDeep(archive);
  const keyMap = new Map();
  const files = [];
  for (const ref of refs) {
    if (keyMap.has(ref.key)) continue;
    const target = issueFileKey(academyId, issueId, ref.key, keyMap.size);
    let key = target;
    try {
      await copy(ref.key, target);
    } catch (err) {
      logger.warn(`docIssue file copy failed (${issueId}): ${err?.message || err}`);
      key = ref.key;
    }
    keyMap.set(ref.key, key);
    files.push({ key, source: ref.key, label: ref.label, fieldLabel: ref.fieldLabel, originalName: ref.originalName });
  }
  for (const item of formArchive || []) {
    const value = next[item.label];
    if (!value) continue;
    const rows = Array.isArray(value) ? value : [value];
    for (const row of rows) {
      for (const field of Object.keys(row || {})) {
        const file = row[field];
        if (file && typeof file.key === "string" && keyMap.has(file.key)) {
          row[field] = { ...file, key: keyMap.get(file.key) };
        }
      }
    }
  }
  return { archive: next, files };
};

const personOf = (user) => ({
  user: user?._id,
  userId: user?.userId,
  userName: user?.userName,
});

/**
 * 지금 이 양식을 발급할 수 있는지(넣어 둔 서명이 모두 등록돼 있는지). 아니면 까닭을 담아 던진다.
 * 결재의 마지막 승인은 승인을 적기 전에 이것을 본다. 승인된 뒤에 발급이 실패하지 않게.
 */
export const assertIssuable = async ({ academyId, form, studentReg }) => {
  const [school, setting] = await Promise.all([
    School(academyId).findById(studentReg.school).select("schoolId").lean(),
    loadSetting(academyId, studentReg.school),
  ]);
  if (school) signsForForm({ form, schoolKey: school.schoolId, setting });
};

/**
 * 발급본을 하나 만든다. 같은 학생·같은 양식의 앞 판은 「replaced」가 된다.
 * 권한 확인은 부르는 쪽이 먼저 한다.
 *
 * @param {object} args
 * @param {string} args.academyId
 * @param {object} args.form Form 문서(data 포함)
 * @param {object} args.studentReg 학생 등록
 * @param {object} args.issuedBy 발급한 사람(바로 발급) 또는 마지막 승인자(신청)
 * @param {{ kind: "request"|"direct", request?: unknown }} args.from
 * @param {object} [args.filled] 발급 때 입력 칸 값
 * @param {Function} [args.copy] 시험용 파일 복사
 * @param {string} [args.zone] 학교 시간대(문서번호의 연도와 찍히는 날짜. 없으면 서울)
 * @returns {Promise<object>} DocIssue
 */
export const issueDocument = async ({ academyId, form, studentReg, issuedBy, from, filled, copy, zone }) => {
  const assembled = await assembleDocData(academyId, studentReg, { kind: "form" });
  if (!assembled) throw new Error("school not found");
  const { dbData, sourceAt, school } = assembled;

  // 서명 자리가 있는데 서명이 없으면 번호를 쓰기 전에 멈춘다.
  const setting = await loadSetting(academyId, studentReg.school);
  const signs = signsForForm({ form, schoolKey: school.schoolId, setting });

  const issueId = new mongoose.Types.ObjectId();
  const schoolData = dbData[school.schoolId];
  const copied = await copyIssueFiles({
    academyId,
    issueId: String(issueId),
    archive: schoolData.archive,
    formArchive: school.formArchive,
    copy,
  });
  schoolData.archive = copied.archive;
  // 렌더러의 사진 칸은 archiveId로 서명 주소를 받는다. 발급본은 issueId로 받는다(frontend ArchiveImage).
  delete schoolData.archiveId;
  schoolData.issueId = String(issueId);
  const signed = await copySigns({
    academyId,
    signs,
    keyOf: (index, sourceKey) => issueFileKey(academyId, issueId, sourceKey, `sign${index}`),
    copy: copy || defaultCopy,
  });

  const last = await DocIssue(academyId)
    .findOne({ "target.registration": studentReg._id, form: form._id })
    .sort({ edition: -1 })
    .select("edition")
    .lean();

  // 번호의 연도, 문서에 찍히는 날짜, 발급일이 모두 이 한 순간이다.
  const issuedAt = new Date();
  const no = await takeDocNo({ academyId, schoolId: studentReg.school, rule: setting?.number, formTitle: form.title, at: issuedAt, zone });
  schoolData.issue = issuedInfo({ at: issuedAt, zone, no, schoolName: school.schoolName, signs: signed.signs });

  const issue = await DocIssue(academyId).create({
    _id: issueId,
    school: studentReg.school,
    schoolId: school.schoolId,
    form: form._id,
    formTitle: form.title,
    no,
    edition: (last?.edition || 0) + 1,
    target: {
      registration: studentReg._id,
      user: studentReg.user,
      userId: studentReg.userId,
      userName: studentReg.userName,
      grade: studentReg.grade != null ? String(studentReg.grade) : undefined,
    },
    render: {
      form: { title: form.title, data: form.data || [] },
      dbData,
      filled: sanitizeFilled(filled),
    },
    files: [...copied.files, ...signed.files],
    from: { kind: from.kind, request: from.request },
    status: "issued",
    sourceAt: sourceAt || undefined,
    issuedBy: personOf(issuedBy),
    issuedAt,
  });

  await DocIssue(academyId).updateMany(
    {
      "target.registration": studentReg._id,
      form: form._id,
      status: "issued",
      _id: { $ne: issue._id },
    },
    { $set: { status: "replaced" } }
  );

  return issue;
};

/**
 * 발급본을 지금 자료로 새 판으로 낸다. 앞 판에 손으로 쓴 입력 칸 값은 자료에 없으므로 앞 판에서 옮긴다.
 *
 * @param {object} args issueDocument의 값에서 from·filled를 뺀 것
 * @param {object} args.issue 앞 판 DocIssue(render까지 읽은 문서)
 */
export const reissueDocument = ({ issue, ...rest }) =>
  issueDocument({ ...rest, from: { kind: "direct" }, filled: issue.render?.filled });

/**
 * 목록에 보낼 모양(본문 render 없이).
 * @param {object} issue
 * @param {{ changed?: boolean }} [extra]
 */
export const issueSummary = (issue, extra = {}) => ({
  _id: issue._id,
  form: issue.form,
  formTitle: issue.formTitle,
  no: issue.no,
  edition: issue.edition,
  target: issue.target,
  from: issue.from,
  status: issue.status,
  issuedBy: issue.issuedBy,
  issuedAt: issue.issuedAt,
  revokedAt: issue.revokedAt,
  reason: issue.reason,
  changed: extra.changed === true,
});
