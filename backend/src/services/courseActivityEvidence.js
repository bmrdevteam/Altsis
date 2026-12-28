/**
 * 수업 평가(세특 등) 초안의 근거로 쓰는, 그 수업 보드 활동의 학생별 결과.
 *
 * 예전에는 평가 초안이 평가 표의 다른 칸(자기평가·수행평가 메모)만 근거로 봤다. 학생이 그 수업 보드에서
 * 낸 퀴즈·과제·평가 활동 결과는 교사가 직접 옮겨 적지 않으면 초안에 닿지 않았고, 참고 칸이 비면
 * 초안은 빈말이 되거나 건너뛰었다(네 기둥 평가: "활동 응답·채점 결과를 평가 근거로 쓰기" 닿지 않음).
 * 평가는 수업에서 실제로 한 활동에 기대야 하므로, 초안을 만드는 쪽(화면에서든 Alter에서든)이
 * 그 수업 보드의 활동 결과를 직접 읽어 학생별 사실 줄로 넘긴다. 세기·점수 계산은 모델이 아니라 이 코드가 한다.
 *
 * 읽는 범위: 그 수업(syllabus)에 딸린 보드의 공개된 활동, 제출된 응답. 초안을 만드는 쪽이 이미 그 수업의
 * 멘토·관리자인지 확인한 뒤에 부른다(services/aiSkills.js executeEvaluationDraftSkill).
 */

import { AltForm, AltSheetRow, Board } from "../models/index.js";
import { gradeQuizRow } from "./altForms.js";

const BOARD_SCAN = 20;
const FORM_SCAN = 40;
const ROW_SCAN = 3000;
const PER_STUDENT = 6;
const TEXT_CHARS = 160;
const COMMENT_CHARS = 120;

// 학생 답이 아닌 문항(안내 글·결재·회람·AI 대화)은 근거로 세지 않는다.
const SKIP = new Set(["content", "approval", "circulation", "aiChat"]);
const TEXT = new Set(["text", "textarea"]);

const idOf = (value) => String(value?._id ?? value ?? "");
const plain = (value) => (value && typeof value.toObject === "function" ? value.toObject() : value || {});
const dataOf = (row) => {
  const data = row?.data;
  if (!data) return {};
  if (data instanceof Map) return Object.fromEntries(data);
  return plain(data);
};
const flat = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const clip = (text, max) => {
  const value = flat(text);
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};
const round1 = (value) => Math.round(value * 10) / 10;
const answerText = (value) => {
  if (Array.isArray(value)) return value.map(answerText).filter(Boolean).join(", ");
  if (value && typeof value === "object") return String(value.text || value.originalName || value.name || "");
  return String(value ?? "");
};

/** 학생이 답하는 문항이 하나라도 있는 활동만 근거가 된다. */
const respondentFields = (form) =>
  (form?.fields || []).map(plain).filter((field) => field.permission !== "owner" && !SKIP.has(field.type));

const quizFieldsOf = (form) =>
  respondentFields(form).filter(
    (field) => field.correctAnswer !== undefined && field.correctAnswer !== null && Number(field.points) > 0
  );

const dateOf = (row) => {
  const at = row?._submittedAt || row?.createdAt;
  const date = at ? new Date(at) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  // 날짜는 한국 시간으로 적는다(서버 시간대와 무관하게).
  const kst = new Date(date.getTime() + 9 * 3600 * 1000);
  return `${kst.getUTCMonth() + 1}/${kst.getUTCDate()}`;
};

/**
 * 한 학생이 한 활동에 낸 응답(여러 번이면 모두)을 한 줄로.
 * substantive: 제출 말고 점수·교사 코멘트·학생 서술 답 가운데 하나라도 있는지.
 */
const activityLine = ({ form, board, rows }) => {
  const name = `「${board?.name ? `${clip(board.name, 30)}/` : ""}${clip(form.title, 40)}」`;
  const sorted = [...rows].sort((a, b) => new Date(a._submittedAt || a.createdAt || 0) - new Date(b._submittedAt || b.createdAt || 0));
  const latest = sorted[sorted.length - 1];
  const parts = [];
  const when = dateOf(latest);
  parts.push(sorted.length > 1 ? `${sorted.length}회 제출${when ? `, 마지막 ${when}` : ""}` : `제출${when ? ` ${when}` : ""}`);

  const quizFields = quizFieldsOf(form);
  if (quizFields.length) {
    // 화면 채점(gradeQuizRow)과 같은 규칙. 저장 기본값인 permission이 빠진 문항은 응답자 문항으로 본다.
    const gradeForm = { fields: (form.fields || []).map((field) => ({ permission: "respondent", ...plain(field) })) };
    const graded = sorted.map((row) => gradeQuizRow(gradeForm, dataOf(row), { now: row._submittedAt || undefined }));
    const total = Math.max(0, ...graded.map((one) => one.total)); // 조건으로 숨은 문항이 있으면 응답마다 총점이 다르다
    if (total) {
      const scores = graded.map((one) => one.score);
      parts.push(
        scores.length > 1
          ? `퀴즈 평균 ${round1(scores.reduce((a, b) => a + b, 0) / scores.length)}/${total}점`
          : `퀴즈 ${scores[0]}/${total}점`
      );
    }
  }

  const assessment = dataOf(latest)._assessment || null;
  const final = assessment?.final || null;
  if (form.settings?.assessmentMode && final && typeof final.score === "number" && Number(final.max) > 0) {
    parts.push(`평가 ${round1(final.score)}/${final.max}점${final.status === "finalized" ? "(확정)" : "(확정 전)"}`);
  }
  const comments = [
    final?.comment,
    ...Object.values(assessment?.byField || {}).map((grade) => grade?.comment),
  ]
    .map(flat)
    .filter(Boolean);
  if (comments.length) parts.push(`교사 코멘트: ${clip(comments.join(" / "), COMMENT_CHARS)}`);

  const latestData = dataOf(latest);
  const said = respondentFields(form)
    .filter((field) => TEXT.has(field.type))
    .map((field) => flat(answerText(latestData[idOf(field)])))
    .filter(Boolean);
  if (said.length) parts.push(`학생 답: ${clip(said.join(" / "), TEXT_CHARS)}`);

  return { text: `${name} ${parts.join(" · ")}`, substantive: parts.length > 1 };
};

/**
 * 학생별 활동 근거 줄을 만든다. No DB.
 * @param {{ forms: object[], boards: object[], rows: object[], studentIds?: string[] }} args
 * @returns {{ byStudent: Map<string, string[]>, activities: number }}
 *   byStudent: 학생 userId(Enrollment.studentId = AltSheetRow._respondentId) → 근거 줄.
 *   activities: 근거로 읽은 활동 수(학생 답 문항이 있고 제출이 하나라도 있는 활동).
 */
export const buildActivityEvidence = ({ forms = [], boards = [], rows = [], studentIds } = {}) => {
  const boardById = new Map(boards.map((board) => [idOf(board), board]));
  const want = Array.isArray(studentIds) ? new Set(studentIds.map((id) => String(id || "").trim()).filter(Boolean)) : null;
  const usable = forms.filter((form) => respondentFields(form).length);
  // 활동 → 학생 → 응답들
  const byForm = new Map(usable.map((form) => [idOf(form), new Map()]));
  for (const row of rows) {
    if (row?.isDraft || row?.isActive === false) continue;
    const perStudent = byForm.get(idOf(row.form));
    const who = String(row._respondentId || "").trim();
    if (!perStudent || !who || (want && !want.has(who))) continue;
    if (!perStudent.has(who)) perStudent.set(who, []);
    perStudent.get(who).push(row);
  }
  const active = usable.filter((form) => byForm.get(idOf(form)).size > 0);
  // 최근 활동이 먼저 보이게(한 학생에게 보여 줄 줄 수를 넘으면 오래된 것부터 뺀다).
  const recency = (form) =>
    Math.max(0, ...[...byForm.get(idOf(form)).values()].flat().map((row) => new Date(row._submittedAt || row.createdAt || 0).getTime() || 0));
  active.sort((a, b) => recency(b) - recency(a));

  const students = want ? [...want] : [...new Set(active.flatMap((form) => [...byForm.get(idOf(form)).keys()]))];
  const byStudent = new Map();
  for (const who of students) {
    const done = [];
    const missed = [];
    for (const form of active) {
      const mine = byForm.get(idOf(form)).get(who);
      if (mine?.length) done.push(activityLine({ form, board: boardById.get(idOf(form.board)), rows: mine }));
      else missed.push(clip(form.title, 30));
    }
    // 낸 것이 '제출'뿐이면(서약 체크·확인 버튼처럼 점수·코멘트·서술 답이 없음) 평가 근거가 아니다.
    // 그것만으로 초안을 쓰면 "실험실 안전 서약을 제출하였습니다" 같은 세특이 나왔다(2026-12-14 하루 평가 7번).
    if (!done.some((one) => one.substantive)) continue;
    const lines = done.slice(0, PER_STUDENT).map((one) => one.text);
    if (done.length > PER_STUDENT) lines.push(`그 밖에 낸 활동 ${done.length - PER_STUDENT}개`);
    // 낸 활동이 하나라도 있을 때만 안 낸 활동을 적는다. 아무것도 안 냈으면 근거가 없는 학생이다.
    if (lines.length && missed.length) {
      lines.push(`내지 않은 활동: ${missed.slice(0, 4).join(", ")}${missed.length > 4 ? ` 외 ${missed.length - 4}개` : ""}`);
    }
    if (lines.length) byStudent.set(who, lines);
  }
  return { byStudent, activities: active.length };
};

/**
 * 그 수업 보드의 활동·응답을 읽어 학생별 근거 줄을 만든다.
 * @param {{ academyId: string, syllabusId: string, studentIds?: string[] }} args
 */
export const loadCourseActivityEvidence = async ({ academyId, syllabusId, studentIds }) => {
  const empty = { byStudent: new Map(), activities: 0 };
  if (!academyId || !syllabusId) return empty;
  const boards = await Board(academyId)
    .find({ syllabus: syllabusId, isActive: { $ne: false } })
    .select("name syllabus")
    .limit(BOARD_SCAN)
    .lean();
  if (!boards.length) return empty;
  const forms = await AltForm(academyId)
    .find({ board: { $in: boards.map((board) => board._id) }, isActive: true, isDraft: { $ne: true } })
    .select("title board fields settings")
    .sort({ createdAt: -1 })
    .limit(FORM_SCAN)
    .lean();
  const usable = forms.filter((form) => respondentFields(form).length);
  if (!usable.length) return empty;
  const ids = Array.isArray(studentIds) ? studentIds.map((id) => String(id || "").trim()).filter(Boolean) : null;
  const rows = await AltSheetRow(academyId)
    .find({
      form: { $in: usable.map((form) => form._id) },
      isDraft: { $ne: true },
      isActive: { $ne: false },
      ...(ids?.length ? { _respondentId: { $in: ids } } : {}),
    })
    .select("form _respondentId _respondentName data _submittedAt createdAt")
    .sort({ createdAt: -1 })
    .limit(ROW_SCAN)
    .lean();
  return buildActivityEvidence({ forms: usable, boards, rows, studentIds: ids || undefined });
};
