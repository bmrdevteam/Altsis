/**
 * School-wide Alt Board todos (approve / grade / outgoing / unsubmitted)
 * Batched queries to avoid per-board / per-form N+1.
 */

import { AltForm, AltSheetRow, Board, Registration } from "../models/index.js";
import { approverTodoProjection, pendingApprovalCondition } from "../utils/approvalPendingQuery.js";
import {
  isBoardMemberAsUser,
  isSeasonScopedBoard,
  canBypassSeasonRegistration,
} from "./boards.js";
import { canViewAllRows } from "./altForms.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";
import {
  assembleSchoolTodos,
  sortSchoolTodos,
} from "../utils/schoolTodosAssemble.js";
import { countRequiredFormProgress } from "../utils/requiredFormProgress.js";

export { assembleSchoolTodos, sortSchoolTodos };

const APPROVER_ROWS_LIMIT = 200;
const PENDING_GRADE_ROWS_LIMIT = 500;

/** 내가 지금 결재할 차례인 응답 */
const loadApproverRows = async (academyId, forms, user) => {
  const orConds = [];
  const approvalFieldIds = [];
  for (const form of forms) {
    for (const field of (form.fields || []).filter((f) => f.type === "approval")) {
      const fid = field._id.toString();
      approvalFieldIds.push(fid);
      // 진행 중인 결재만: 최종 결재자는 끝난 결재에도 approver로 남아 있다
      const pending = pendingApprovalCondition(fid);
      orConds.push(
        { form: form._id, [`data.${fid}.currentApproverUserId`]: user.userId, ...pending },
        { form: form._id, [`data.${fid}.approver.userId`]: user.userId, ...pending }
      );
    }
  }
  if (orConds.length === 0) return [];
  return AltSheetRow(academyId)
    .find({ ...submittedSheetRowFilter(), $or: orConds })
    .select(approverTodoProjection(approvalFieldIds))
    .sort({ _submittedAt: -1 })
    .limit(APPROVER_ROWS_LIMIT)
    .lean();
};

/**
 * 들어갈 수 없는 보드에서 나에게 온 결재(결재자를 학교 전체에서 고르는 활동). 결재 말고는 아무것도 싣지 않는다.
 * 범위를 다시 「보드」로 돌린 활동도 본다: 그 전에 받은 결재가 진행 중일 수 있다.
 */
const loadOutsideApprovals = async (academyId, school, user, openBoardIds) => {
  const forms = await AltForm(academyId)
    .find({ school: school._id, board: { $nin: openBoardIds }, isActive: true, isDraft: { $ne: true }, "settings.approverRange": { $exists: true } })
    .select("title board fields settings")
    .lean();
  const approverRows = await loadApproverRows(academyId, forms, user);
  if (approverRows.length === 0) return [];
  const used = new Set(approverRows.map((row) => String(row.form)));
  const usedForms = forms.filter((form) => used.has(String(form._id)));
  const boards = await Board(academyId)
    .find({ _id: { $in: usedForms.map((form) => form.board) }, isActive: true })
    .lean();
  return assembleSchoolTodos({ boards, forms: usedForms, myRows: [], approverRows, user, zone: await loadSchoolTimeZone(academyId) })
    .filter((item) => item.kind === "approve")
    .map((item) => ({ ...item, outside: true }));
};

/**
 * Accessible alt boards + forms + myRows for a user (shared by todos / goals).
 *
 * @param {string} academyId
 * @param {Object} school
 * @param {Object} user
 * @param {string|null} currentSeasonId
 * @returns {Promise<{ boards: Object[], forms: Object[], myRows: Object[], timeZone: string }|null>} timeZone은 학원의 시간대 — 이 문맥으로 회차를 판정하는 곳(할 일·목표·Alter)이 같이 쓴다
 */
export const loadAccessibleAltBoardFormsContext = async (
  academyId,
  school,
  user,
  currentSeasonId = null
) => {
  const boards = await Board(academyId).find({
    school: school._id,
    isActive: true,
    boardMode: "alt",
    $or: [
      { scope: "school" },
      { scope: { $exists: false } },
      { scope: null },
      ...(currentSeasonId
        ? [{ scope: "season", season: currentSeasonId }]
        : []),
    ],
  });

  const registrations = await Registration(academyId)
    .find({
      user: user._id,
      schoolId: school.schoolId,
      isActivated: true,
    })
    .select("season role")
    .lean();

  const roleBySeason = new Map(
    registrations.map((r) => [
      r.season?.toString?.() ?? String(r.season),
      r.role,
    ])
  );
  const registeredSeasonIds = new Set(roleBySeason.keys());

  const seasonRole = currentSeasonId
    ? roleBySeason.get(String(currentSeasonId)) || null
    : registrations[0]?.role || null;

  const accessibleBoards = [];
  for (const board of boards) {
    if (isSeasonScopedBoard(board)) {
      if (!canBypassSeasonRegistration(board, user)) {
        if (!registeredSeasonIds.has(board.season.toString())) {
          continue;
        }
      }
    }

    const boardRole = isSeasonScopedBoard(board)
      ? roleBySeason.get(board.season.toString()) || null
      : seasonRole;

    if (isBoardMemberAsUser(board, user, boardRole)) {
      accessibleBoards.push(board);
    }
  }

  if (accessibleBoards.length === 0) {
    return null;
  }

  const accessibleBoardIds = accessibleBoards.map((b) => b._id);

  const forms = await AltForm(academyId)
    .find({
      board: { $in: accessibleBoardIds },
      isActive: true,
      isDraft: { $ne: true },
    })
    .lean();

  if (forms.length === 0) {
    return null;
  }

  const formIds = forms.map((f) => f._id);

  const myRows = await AltSheetRow(academyId)
    .find({
      form: { $in: formIds },
      _respondent: user._id,
      ...submittedSheetRowFilter(),
    })
    .select(
      "form createdAt data _submittedAt _respondentName _respondentClass _respondentId"
    )
    .lean();

  return { boards: accessibleBoards, forms, myRows, schoolRole: seasonRole, timeZone: await loadSchoolTimeZone(academyId) };
};

/**
 * @param {string} academyId
 * @param {Object} school - school document
 * @param {Object} user - req.user
 * @param {string|null} currentSeasonId
 * @returns {Promise<{ items: Object[], count: number }>}
 */
export const getSchoolTodosForUser = async (
  academyId,
  school,
  user,
  currentSeasonId = null
) => {
  const ctx = await loadAccessibleAltBoardFormsContext(
    academyId,
    school,
    user,
    currentSeasonId
  );

  const outside = await loadOutsideApprovals(
    academyId,
    school,
    user,
    (ctx?.boards || []).map((board) => board._id)
  );
  if (!ctx) {
    return { items: sortSchoolTodos(outside), count: outside.length };
  }

  const { boards: accessibleBoards, forms, myRows, schoolRole } = ctx;
  const approverRows = await loadApproverRows(academyId, forms, user);

  const boardsById = new Map(
    accessibleBoards.map((b) => [b._id.toString(), b])
  );
  const gradeFormIds = [];
  for (const form of forms) {
    if (!form.settings?.assessmentMode) continue;
    if (form.settings?.directInputMode) continue;
    const board = boardsById.get(form.board.toString());
    if (!board) continue;
    if (!canViewAllRows(form, board, user, schoolRole)) continue;
    gradeFormIds.push(form._id);
  }

  let pendingGradeRows = [];
  if (gradeFormIds.length > 0) {
    pendingGradeRows = await AltSheetRow(academyId)
      .find({
        form: { $in: gradeFormIds },
        ...submittedSheetRowFilter(),
        _respondent: { $exists: true, $ne: null },
        _submittedAt: { $exists: true, $ne: null },
        "data._assessment.final.status": { $ne: "finalized" },
      })
      .select("form _submittedAt createdAt")
      .sort({ _submittedAt: -1 })
      .limit(PENDING_GRADE_ROWS_LIMIT)
      .lean();
  }

  const items = assembleSchoolTodos({
    boards: accessibleBoards,
    forms,
    myRows,
    approverRows,
    pendingGradeRows,
    user,
    schoolRole: schoolRole || null,
    zone: ctx.timeZone,
  });

  const all = outside.length ? sortSchoolTodos([...items, ...outside]) : items;
  return { items: all, count: all.length };
};

/**
 * Required-form progress for goals (submitted / total).
 *
 * @param {string} academyId
 * @param {Object} school
 * @param {Object} user
 * @param {string|null} currentSeasonId
 * @returns {Promise<{ submitted: number, total: number }>}
 */
export const getRequiredFormProgressForUser = async (
  academyId,
  school,
  user,
  currentSeasonId = null
) => {
  if (school.boardEnabled === false) {
    return { submitted: 0, total: 0 };
  }

  const ctx = await loadAccessibleAltBoardFormsContext(
    academyId,
    school,
    user,
    currentSeasonId
  );

  if (!ctx) {
    return { submitted: 0, total: 0 };
  }

  return countRequiredFormProgress({
    boards: ctx.boards,
    forms: ctx.forms,
    myRows: ctx.myRows,
    user,
    schoolRole: ctx.schoolRole,
    zone: ctx.timeZone,
  });
};
