/**
 * 문서(출력 양식)에 들어갈 학생 자료를 서버에서 만든다.
 *
 * 문서 화면의 실시간 보기, 발급본, Alter 문서 점검이 모두 이 한 곳을 쓴다.
 * - scope "viewer": 보는 사람 권한으로 거른다. 기록은 archiveViewableLabels, 평가는 학생 본인이면
 *   그 학기 양식에서 학생에게 열린 항목만(교사 전용 항목은 서버에서부터 내리지 않는다).
 * - scope "form": 발급본. 양식 항목 모두(사용자 결정 2026-12-21). 권한 확인은 부르는 쪽이 먼저 한다.
 */
import {
  Archive,
  Enrollment,
  Registration,
  School,
  Season,
} from "../models/index.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { archiveViewableLabels } from "./archiveAuthority.js";
import { isParentAccount, isParentOf } from "./parentAccess.js";
import {
  formArchiveRenderSchema,
  groupEvaluationRows,
  pickArchive,
  studentEvaluation,
  studentEvaluationLabelsBySeason,
  subjectLabelsBySeason,
} from "../utils/docData.js";

import { STUDENT_SECTION, studentInfo } from "./docStudentInfo.js";
import { subjectItemBases } from "../utils/subjectItems.js";

const idText = (value) => String(value?._id ?? value ?? "");

/**
 * 이 사용자가 이 학생 등록의 문서를 보는 자리.
 * 학생 본인, 학교 관리자, 그 학생 학기의 교사, 그 학생의 학부모만 길이 있다.
 * @returns {Promise<{ self: boolean, manager: boolean, teacher: boolean, parent: boolean, userId: unknown, studentReg: object } | null>}
 */
export const docViewerFacts = async (academyId, user, studentReg) => {
  if (!user || !studentReg) return null;
  const self = idText(studentReg.user) === idText(user._id);
  const manager = isSchoolManager(user, studentReg.school);
  const teacher =
    !self &&
    Boolean(
      await Registration(academyId).exists({
        season: studentReg.season,
        user: user._id,
        role: "teacher",
      })
    );
  // 학부모: 이 학생 등록에 학부모로 연결돼 있으면 학생 본인이 보는 만큼 본다(#2363). 발급·신청 자리는 아니다.
  const parent = !self && isParentOf(studentReg, user._id);
  if (!self && !manager && !teacher && !parent) return null;
  return { self, manager, teacher, parent, parentAccount: isParentAccount(user), userId: user._id, studentReg };
};

/** 문서 자료의 원천(기록·수강)이 마지막으로 바뀐 때. 발급본의 「바뀜」 판정에 쓴다. */
const latestOf = (...dates) =>
  dates.filter(Boolean).reduce((a, b) => (new Date(a) > new Date(b) ? a : b), null);

/**
 * 원천 자료를 읽는다. 평가 행을 만들 때는 수강을 만든 순서대로 본다(예전 화면과 같은 묶음).
 */
const loadSources = async (academyId, studentReg) => {
  const [school, archive, enrollments, seasons] = await Promise.all([
    School(academyId).findById(studentReg.school).select("schoolId schoolName formArchive subjectItems").lean(),
    Archive(academyId).findOne({ school: studentReg.school, user: studentReg.user }),
    // evaluation은 암호화 칸이라 lean 없이 읽어야 풀린다(암호문 칸 _ct·_ac도 함께 읽힌다).
    Enrollment(academyId)
      .find({ school: studentReg.school, student: studentReg.user })
      .select("-info -temp -memo")
      .sort({ createdAt: 1 }),
    Season(academyId)
      .find({ school: studentReg.school })
      .select("subjects formEvaluation")
      .lean(),
  ]);
  return { school, archive, enrollments, seasons };
};

/**
 * 문서 자료를 만든다. 렌더러(EditorParser)가 그대로 읽는 모양이다:
 * `{ [schoolId]: { student, archive, archiveId, evaluation, formArchive } }`.
 *
 * @param {string} academyId
 * @param {object} studentReg 학생 등록
 * @param {{ kind: "viewer", facts: object } | { kind: "form" }} scope
 * @returns {Promise<{ dbData: object, sourceAt: Date|null, school: object, archive: object|null } | null>}
 */
export const assembleDocData = async (academyId, studentReg, scope) => {
  const { school, archive, enrollments, seasons } = await loadSources(
    academyId,
    studentReg
  );
  if (!school) return null;

  const viewer = scope?.kind === "viewer" ? scope.facts : null;
  const archiveAllowed = viewer
    ? archiveViewableLabels(school.formArchive, viewer)
    : null;
  // 학생 본인으로만 보는 사람(관리자·그 학기 교사가 아닌)에게는 학생에게 열린 평가 항목만.
  // 학부모도 학생 본인과 같은 범위다.
  const studentOnly = Boolean((viewer?.self || viewer?.parent) && !viewer.manager && !viewer.teacher);
  const studentLabels = studentOnly ? studentEvaluationLabelsBySeason(seasons) : null;

  const visibleEnrollments = enrollments.map((doc) => doc.toObject()).map((enrollment) => ({
    ...enrollment,
    evaluation: studentLabels
      ? studentEvaluation(enrollment, studentLabels)
      : enrollment.evaluation || {},
  }));

  const labelsBySeason = subjectLabelsBySeason(seasons);
  const itemBases = subjectItemBases(school.subjectItems, [...labelsBySeason.values()].flat());
  const dbData = {
    [school.schoolId]: {
      [STUDENT_SECTION]: studentInfo(studentReg),
      archive: pickArchive(archive?.data, archiveAllowed),
      archiveId: archive?._id ? String(archive._id) : undefined,
      evaluation: groupEvaluationRows(
        visibleEnrollments,
        labelsBySeason,
        school.subjectItems
      ),
      ...(Object.keys(itemBases).length ? { subjectItemBases: itemBases } : {}),
      formArchive: formArchiveRenderSchema(school.formArchive),
    },
  };

  return {
    dbData,
    sourceAt: latestOf(
      archive?.updatedAt,
      ...enrollments.map((enrollment) => enrollment.updatedAt)
    ),
    school,
    archive,
  };
};

/**
 * 원천 자료가 마지막으로 바뀐 때만 싸게 읽는다(발급본 목록의 「바뀜」 표시).
 * @returns {Promise<Date|null>}
 */
export const readDocSourceAt = async (academyId, studentReg) => {
  const [archive, enrollment] = await Promise.all([
    Archive(academyId)
      .findOne({ school: studentReg.school, user: studentReg.user })
      .select("updatedAt")
      .lean(),
    Enrollment(academyId)
      .findOne({ school: studentReg.school, student: studentReg.user })
      .select("updatedAt")
      .sort({ updatedAt: -1 })
      .lean(),
  ]);
  return latestOf(archive?.updatedAt, enrollment?.updatedAt);
};
