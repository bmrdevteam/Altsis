/**
 * Pure school-todos assembly (no DB) — used by service + unit tests
 */

import {
  getAltBoardRole,
  canViewAllRows,
  owesForm,
  shouldShowUnsubmittedTodo,
  isFormRequiredMode,
  getRequiredResponseCount,
  getEffectiveTodoCloseAt,
} from "../services/altForms.js";
import {
  isCurrentApprover,
  normalizeApprovalValue,
} from "./approvalLine.js";

/**
 * @param {Array} todos
 * @returns {Array}
 */
export const sortSchoolTodos = (todos) => {
  const kindRank = { approve: 0, grade: 1, outgoing: 2, unsubmitted: 3 };
  return [...todos].sort((a, b) => {
    const kr = (kindRank[a.kind] ?? 9) - (kindRank[b.kind] ?? 9);
    if (kr !== 0) return kr;
    const at = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
    const bt = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
    return bt - at;
  });
};

/**
 * 메모리에서 할 일 항목 조립
 *
 * @param {Object} params
 * @param {Object[]} params.boards - accessible boards
 * @param {Object[]} params.forms
 * @param {Object[]} params.myRows
 * @param {Object[]} params.approverRows
 * @param {Object[]} [params.pendingGradeRows] - 미확정 평가 응답 행
 * @param {Object} params.user - req.user
 * @param {Date} [params.now]
 * @param {string|null} [params.schoolRole] teacher|student|manager
 * @param {string} [params.zone] 학원의 시간대(요일마다 회차)
 * @returns {Object[]}
 */
export const assembleSchoolTodos = ({
  boards,
  forms,
  myRows,
  approverRows,
  pendingGradeRows = [],
  user,
  now = new Date(),
  schoolRole = null,
  zone,
}) => {
  const formsByBoard = new Map();
  for (const form of forms) {
    const bid = form.board.toString();
    if (!formsByBoard.has(bid)) formsByBoard.set(bid, []);
    formsByBoard.get(bid).push(form);
  }

  const myRowsByForm = new Map();
  for (const row of myRows) {
    const fid = row.form.toString();
    if (!myRowsByForm.has(fid)) myRowsByForm.set(fid, []);
    myRowsByForm.get(fid).push(row);
  }

  const approverRowsByForm = new Map();
  for (const row of approverRows) {
    const fid = row.form.toString();
    if (!approverRowsByForm.has(fid)) approverRowsByForm.set(fid, []);
    approverRowsByForm.get(fid).push(row);
  }

  const pendingGradeByForm = new Map();
  for (const row of pendingGradeRows) {
    const fid = row.form.toString();
    if (!pendingGradeByForm.has(fid)) pendingGradeByForm.set(fid, []);
    pendingGradeByForm.get(fid).push(row);
  }

  const todos = [];

  for (const board of boards) {
    const boardId = board._id;
    const boardIdStr = boardId.toString();
    const boardTitle = board.name;
    const boardForms = formsByBoard.get(boardIdStr) || [];
    if (!boardForms.length) continue;

    const altRole = getAltBoardRole(board, user, schoolRole);

    for (const form of boardForms) {
      const formId = form._id;
      const formIdStr = formId.toString();
      const formMyRows = myRowsByForm.get(formIdStr) || [];
      const approvalFields = (form.fields || []).filter(
        (f) => f.type === "approval"
      );
      const grader = canViewAllRows(form, board, user, schoolRole);

      if (
        grader &&
        form.settings?.assessmentMode &&
        !form.settings?.directInputMode
      ) {
        const pending = pendingGradeByForm.get(formIdStr) || [];
        if (pending.length > 0) {
          let newest = null;
          let oldest = null;
          for (const row of pending) {
            const t = row._submittedAt || row.createdAt;
            if (!t) continue;
            if (!newest || new Date(t) > new Date(newest)) newest = t;
            if (!oldest || new Date(t) < new Date(oldest)) oldest = t;
          }
          todos.push({
            kind: "grade",
            boardId,
            boardTitle,
            formId,
            formTitle: form.title,
            pendingCount: pending.length,
            progress: String(pending.length),
            submittedAt: newest,
            // 가장 오래 기다린 제출. 급한 차례는 이것으로 정한다(submittedAt은 목록 화면의 최신 표시용).
            oldestSubmittedAt: oldest,
            assessmentMode: true,
          });
        }
      }

      if (approvalFields.length > 0) {
        const formApproverRows = approverRowsByForm.get(formIdStr) || [];

        for (const row of formApproverRows) {
          for (const field of approvalFields) {
            const fid = field._id.toString();
            const raw = row.data?.[fid];
            if (!isCurrentApprover(raw, user.userId, field)) continue;
            const normalized = normalizeApprovalValue(raw, field);
            todos.push({
              kind: "approve",
              boardId,
              boardTitle,
              formId,
              formTitle: form.title,
              rowId: row._id,
              fieldId: fid,
              fieldLabel: field.label,
              stepLabel: normalized?.steps?.[normalized.currentStep]?.label,
              respondentName: row._respondentName,
              respondentClass: row._respondentClass,
              respondentId: row._respondentId,
              submittedAt: row._submittedAt || row.createdAt,
            });
          }
        }

        for (const row of formMyRows) {
          for (const field of approvalFields) {
            const fid = field._id.toString();
            const raw = row.data?.[fid];
            if (isCurrentApprover(raw, user.userId, field)) continue;
            const normalized = normalizeApprovalValue(raw, field);
            if (!normalized || normalized.overallStatus !== "pending") {
              continue;
            }
            const step = normalized.steps?.[normalized.currentStep];
            const currentStep =
              typeof normalized.currentStep === "number"
                ? normalized.currentStep
                : 0;
            const totalSteps = normalized.steps?.length || 0;
            todos.push({
              kind: "outgoing",
              boardId,
              boardTitle,
              formId,
              formTitle: form.title,
              rowId: row._id,
              fieldId: fid,
              fieldLabel: field.label,
              stepLabel: step?.label,
              currentApproverName: step?.approver?.userName,
              currentApproverId: step?.approver?.userId,
              currentStep,
              totalSteps,
              progress:
                totalSteps > 0
                  ? `${Math.min(currentStep + 1, totalSteps)}/${totalSteps}`
                  : undefined,
              submittedAt: row._submittedAt || row.createdAt,
            });
          }
        }
      }

      if (!owesForm(form, board, user, schoolRole)) continue;
      if (!altRole) continue;
      if (!isFormRequiredMode(form)) continue;
      if (form.settings?.directInputMode) continue;
      if (!shouldShowUnsubmittedTodo(form, formMyRows, now, zone)) {
        continue;
      }

      const target = getRequiredResponseCount(form, zone);
      const effectiveClose = getEffectiveTodoCloseAt(form, now, formMyRows, zone);
      todos.push({
        kind: "unsubmitted",
        boardId,
        boardTitle,
        formId,
        formTitle: form.title,
        myResponseCount: formMyRows.length,
        requiredResponseCount: target,
        progress:
          target != null ? `${formMyRows.length}/${target}` : undefined,
        quizMode: !!form.settings?.quizMode,
        assessmentMode: !!form.settings?.assessmentMode,
        closeAt: effectiveClose || null,
      });
    }
  }

  return sortSchoolTodos(todos);
};
