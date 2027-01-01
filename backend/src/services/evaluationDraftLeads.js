/**
 * 근거가 없어 평가 초안을 쓰지 못한 학생에게서 찾을 수 있는 실마리.
 *
 * 「칸을 채워 주세요」로만 끝나면 교사는 학생마다 무엇이 비었는지 다시 찾아야 했다(2026-12-31 비교 측정: 에이전트가 27 Alt를 쓰고도
 * 세 학생에게 똑같은 「태도와 활동을 확인하세요」만 적었다). 여기서는 그 학생이 이 수업 보드에서 내지 않은 활동과, 이 교사가 볼 수 있는
 * 다른 수업에 적힌 글을 코드가 찾아 학생마다 보인다. 다른 수업의 글은 이 수업의 근거가 아니므로 초안에는 넣지 않는다.
 */

import { AltForm, AltSheetRow, Board, Enrollment, Syllabus } from "../models/index.js";
import { logger } from "../log/logger.js";
import { leadsText } from "./aiAlterPublic.js";
import { isAccessListCustom } from "../utils/formAccess.js";
import { isEmptyEval } from "../utils/evaluationCsv.js";
import { evaluationText } from "../utils/evaluationText.js";

const STUDENTS = 10; // core/draftLeads.js가 보이는 수와 같다
const COURSES = 60;
const FORMS = 40;
const TITLE_CHARS = 40;
const TEXT_CHARS = 90;
const SKIP_FIELDS = new Set(["content", "approval", "circulation", "aiChat"]);

const idOf = (value) => String(value?._id ?? value ?? "");
const clip = (text, max) => {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};
const push = (map, key, value) => map.set(key, [...(map.get(key) || []), value]);

/** 수업 보드의 공개된 활동 가운데 그 학생이 내지 않은 것. 명단을 따로 정한 활동은 받을 사람인지 알 수 없어 뺀다. */
const loadMissed = async ({ academyId, syllabusId, ids }) => {
  const missed = new Map();
  const boards = await Board(academyId).find({ syllabus: syllabusId, isActive: { $ne: false } }).select("_id").lean();
  if (!boards.length) return missed;
  const forms = (
    await AltForm(academyId)
      .find({ board: { $in: boards.map((one) => one._id) }, isActive: true, isDraft: { $ne: true } })
      .select("title fields.type fields.permission members")
      .sort({ createdAt: -1 })
      .limit(FORMS)
      .lean()
  ).filter((form) => !isAccessListCustom(form.members) && (form.fields || []).some((field) => field.permission !== "owner" && !SKIP_FIELDS.has(field.type)));
  if (!forms.length) return missed;
  const rows = await AltSheetRow(academyId)
    .find({ form: { $in: forms.map((form) => form._id) }, _respondentId: { $in: ids }, isDraft: { $ne: true }, isActive: { $ne: false } })
    .select("form _respondentId")
    .lean();
  const done = new Set(rows.map((row) => `${idOf(row.form)}:${row._respondentId}`));
  for (const id of ids) for (const form of forms) if (!done.has(`${idOf(form)}:${id}`)) push(missed, id, clip(form.title, TITLE_CHARS));
  return missed;
};

/** 같은 학기에 이 교사가 맡은(학교 관리자는 학교의) 다른 수업에 적힌 글. */
const loadElsewhere = async ({ academyId, syllabusId, seasonId, schoolId, userId, schoolWide, ids, labels }) => {
  const elsewhere = new Map();
  const courses = await Syllabus(academyId)
    .find({ season: seasonId, school: schoolId, _id: { $ne: syllabusId }, ...(schoolWide ? {} : { "teachers._id": userId }) })
    .select("classTitle")
    .limit(COURSES)
    .lean();
  if (!courses.length) return elsewhere;
  const titles = new Map(courses.map((one) => [idOf(one), one.classTitle]));
  // 평가는 암호화 필드라 암호문과 인증값을 함께 골라야 풀린다.
  const rows = await Enrollment(academyId)
    .find({ syllabus: { $in: courses.map((one) => one._id) }, studentId: { $in: ids } })
    .select("studentId syllabus +evaluation _ct _ac")
    .sort({ _id: 1 });
  for (const row of rows) {
    for (const label of labels) {
      const value = row.evaluation?.[label];
      if (!isEmptyEval(value)) push(elsewhere, String(row.studentId), { from: clip(titles.get(idOf(row.syllabus)), TITLE_CHARS), text: clip(evaluationText(value), TEXT_CHARS) });
    }
  }
  return elsewhere;
};

/** 그 학생들이 내지 않은 활동(missed)과 다른 수업의 글(elsewhere). 학생 아이디로 찾는다. */
export const findLeads = async (where) => {
  const [missed, elsewhere] = await Promise.all([loadMissed(where), loadElsewhere(where)]);
  return { missed, elsewhere };
};

/** 실마리를 읽어 글로 만든다. 읽지 못해도 초안과 알림은 그대로 나가야 하므로 빈 글로 넘어간다. */
export const draftLeads = async ({ rows = [], title, ...where }) => {
  if (!rows.length) return "";
  const ids = rows.slice(0, STUDENTS).map((row) => row.studentId);
  try {
    const { missed, elsewhere } = await findLeads({ ...where, ids });
    return leadsText({ rows, title, labels: where.labels, missed, elsewhere });
  } catch (error) {
    logger.warn(`evaluation draft: leads failed: ${error?.message || error}`);
    return "";
  }
};
