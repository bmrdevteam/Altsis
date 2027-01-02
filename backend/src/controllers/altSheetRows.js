/**
 * AltSheetRowAPI namespace
 * @namespace APIs.AltSheetRowAPI
 * @see TAltSheetRow in {@link Models.AltSheetRow}
 */
import { outputsByForm } from "../utils/activityOutput.js";
import { assessmentScoreError } from "../services/assessmentGrade.js";
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { AltForm, AltFormDupCounter, AltSheet, AltSheetRow, User, School } from "../models/index.js";
import {
  getAltBoardRole,
  canRespondForm,
  conditionClock,
  canViewAllRows,
  isFormMember,
  getFormViewerRole,
  checkMultipleResponseLimit,
  isWeekdayScheduleEnabled,
  resolveOccurrenceKey,
  getVisibleRowFields,
  applyAssessmentOnSubmit,
  filterSheetRowDataForViewer,
  applyAssessmentGradePatch,
  finalizeAssessment,
  unfinalizeAssessment,
  recomputeAssessmentTotals,
  getDuplicateCheckFields,
  buildDupCounterKeys,
  dupFieldType,
} from "../services/altForms.js";
import {
  claimDupKeys,
  claimMovedDupKeys,
  releaseCounterKeys,
  rowCounterKeys,
} from "../services/dupCounters.js";
import { missingAmong, tallySubmissions } from "../services/formRespondents.js";
import { resolveSheetRowListAccess, scalarFieldFilters } from "../services/sheetRowListAccess.js";
import { hasSubmittedForReveal } from "../services/quizReveal.js";
import { forgetAttempt, settleExpiredAttempts } from "../services/quizExam.js";
import { isExamForm } from "../services/quizExamRules.js";
import { gradeQuizRow, manualScoresAfterEdit, quizCells } from "../services/quizGrade.js";
import {
  checkDraftSaveLimit,
  spentRows,
  collectRespondentFieldData,
  canOwnerDeleteDraft,
  needsAllowResubmitToEdit,
} from "../services/sheetRowDraft.js";
import { answerError, respondentFieldsOf, visibleAnswers } from "../services/responseAnswers.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { freeSeats, isSeatFieldType } from "../services/dupSeats.js";
import { saveRejected } from "../services/rejectedSeat.js";
import { counterLimitOf } from "../services/formCounterFull.js";
import { CAPACITY_LOCK, respondentLock, SubmitBusyError, submitLocks } from "../services/submitLocks.js";
import { keepSlotOpen, preRegResubmit, releaseSlots, responseRowFilter, SLOT_MOVE_ERRORS, slotPickOf } from "../services/preRegSlots.js";
import {
  submittedSheetRowFilter,
  isDraftSheetRow,
  seatHolderFilter,
  splitSheetRows,
} from "../utils/sheetRowQuery.js";
import { loadWorkflowCandidateMaps } from "../services/workflowCandidates.js";
import { boardAccess } from "../services/boardAccess.js";
import { respondentOf } from "../services/respondent.js";
import { fromOf } from "../services/activityNext.js";
import { recalculated } from "../utils/activityCalc.js";
import { getSchoolTodosForUser } from "../services/schoolTodos.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { sendAutoNotification, isBoardNotificationEnabled } from "../services/notifications.js";
import { notices } from "../notices/catalog.js";
import { isSchoolNotificationOn, SCHOOL_NOTIFICATION_OFF } from "../services/schoolNotifications.js";
import { recordFormReminder } from "../services/formNotices.js";
import { dueParts, reminderMessageOf } from "../utils/formNoticeTimes.js";
import {
  sendApprovalActionNotifications,
  sendApprovalCancelNotifications,
} from "../services/approvalActionNotify.js";
import { validateBulkApproveRequest } from "../utils/bulkApproveGuard.js";
import {
  APPROVAL_LIST_MAX_LIMIT,
  buildApprovalListPage,
  hasFieldFilters,
  parseApprovalListQuery,
} from "../utils/sheetApprovalList.js";
import { sanitizeSpecialAnswers } from "../utils/formSpecialAnswer.js";
import { choiceAnswerError } from "../utils/formChoiceAnswer.js";
import { findRowConflict } from "../utils/sheetRowConflict.js";
import { findLiveBoard, loadLiveFormBoard } from "../services/liveFormBoard.js";
import { approvalListProjection, dbSearchedLongTextIds, matchLongTextRowIds } from "../utils/approvalListSearch.js";
import { anyPendingApprovalCondition, pendingApprovalCondition } from "../utils/approvalPendingQuery.js";
import { sheetRowFieldsProjection } from "../utils/sheetRowFields.js";
import { authorizeSheetRowFieldUpdate } from "../utils/sheetRowUpdate.js";
import { applyApprovalLineEdit } from "../utils/approvalLineEdit.js";
import {
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { sheetCsvDocs } from "../services/sheetCsvImport.js";
import { cellChangesError, saveSheetCells } from "../services/sheetCellSave.js";
import {
  validateApprovalSubmit,
  buildApprovalOnSubmit,
  formHasApprovalGroups,
  validateCirculationSubmit,
  buildCirculationOnSubmit,
  collectStoredCirculatees,
  addedCirculatees,
  applyApprovalAction,
  applyApprovalCancel,
  canCancelLastApproval,
  isCurrentApprover,
  isApprovalLocked,
  isCirculatee,
  isStoredCirculatee,
  normalizeApprovalValue,
} from "../utils/approvalLine.js";
import { fail, sentence, bodyOf } from "../messages/sentences.js";

/** 양식 판정에 넘길 「보드 보는 사람」: 학기 확인과 그 학기 역할(services/boardAccess.js). */
const boardViewerOf = (academyId, board, user) =>
  boardAccess(academyId, board, user);

const pendingFieldMeta = (field) => ({
  _id: String(field._id),
  label: field.label || "",
  type: field.type,
  ...(field.type === "content" ? { content: field.content || "" } : {}),
  ...(field.options?.length ? { options: field.options } : {}),
  ...(field.type === "approval"
    ? { approvalLine: field.approvalLine || undefined }
    : {}),
});

const serializeRowForViewer = (row, form, board, user, viewer) => {
  const payload =
    typeof row.toObject === "function" ? row.toObject() : { ...row };
  const role = getAltBoardRole(board, user, viewer);
  const canSeeFull =
    role === "admin" ||
    role === "writer" ||
    canViewAllRows(form, board, user, viewer);
  const viewerRole =
    getFormViewerRole(form, board, user, viewer) || "respondent";
  payload.data = filterSheetRowDataForViewer(form, payload.data, {
    role: viewerRole,
    canSeeFull,
  });
  return payload;
};

const dupModels = (academyId) => ({
  Counter: AltFormDupCounter(academyId),
  Row: AltSheetRow(academyId),
});
const dupKind = (mine) => (mine ? "combinationMine" : "combinationTaken"); // 「이미 신청한 자리」 / 「이미 마감된 자리」

const readSheetData = (data) =>
  data instanceof Map ? Object.fromEntries(data) : { ...(data || {}) };

const sortMyRowsForReview = (rows = []) => {
  const { draftRows, submittedRows } = splitSheetRows(rows);
  const byTime = (key) => (a, b) => {
    const ta = a[key] ? new Date(a[key]).getTime() : 0;
    const tb = b[key] ? new Date(b[key]).getTime() : 0;
    return tb - ta;
  };
  draftRows.sort(byTime("_updatedAt"));
  submittedRows.sort(byTime("_submittedAt"));
  return [...draftRows, ...submittedRows];
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function CAltSheetRowDraft API
 * @description 미제출 초안 저장 (필수·중복·결재·퀴즈 없음)
 */
export const saveDraft = async (req, res) => {
  try {
    for (let field of ["form", "data"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.body.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    // 서명·손그림·위치: 이 아카데미 양식 첨부·올바른 좌표만 받는다
    const specialAnswerError = sanitizeSpecialAnswers(
      form.fields,
      req.body.data,
      req.user.academyId
    );
    if (specialAnswerError) {
      return res.status(400).send(specialAnswerError);
    }

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    const zone = await requestTimeZone(req); // 회차 판정은 이 요청 내내 같은 시간대
    const respondCheck = canRespondForm(
      form,
      board,
      req.user,
      new Date(),
      viewer,
      zone
    );
    if (!respondCheck.allowed) {
      return res.status(403).send(bodyOf(respondCheck));
    }
    if (isExamForm(form)) return fail(res, 409, "examUseScreen"); // 시험은 services/quizExam.js 한 길로만 풀고 낸다
    const respondent = await respondentOf({ academyId: req.user.academyId, board, user: req.user });

    const myRows = await AltSheetRow(req.user.academyId)
      .find({
        form: form._id,
        _respondent: req.user._id,
        isActive: true,
      })
      .lean();
    const { draftRows, submittedRows } = splitSheetRows(myRows);

    let existing = null;
    if (req.body.row) {
      existing = await AltSheetRow(req.user.academyId).findById(req.body.row);
      if (!existing || !existing.isActive) {
        return res.status(404).send({ message: __NOT_FOUND("row") });
      }
      const existingFormId = existing.form?._id || existing.form;
      if (String(existingFormId) !== String(form._id)) {
        return fail(res, 400, "formMismatch");
      }
      const respondentId = existing._respondent?._id || existing._respondent;
      if (!respondentId || String(respondentId) !== String(req.user._id)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
      if (!isDraftSheetRow(existing)) {
        return fail(res, 400, "submittedResponseNeedsSubmit");
      }
    }

    const requestedOccurrenceKey =
      typeof req.body.weekdayOccurrenceKey === "string"
        ? req.body.weekdayOccurrenceKey
        : null;
    const limitCheck = checkDraftSaveLimit(form, submittedRows, draftRows, {
      updatingDraftId: existing?._id?.toString?.(),
      now: new Date(),
      occurrenceKey: requestedOccurrenceKey,
      zone,
    });
    if (!limitCheck.allowed) {
      return res.status(409).send(bodyOf(limitCheck));
    }
    if (!existing && limitCheck.existingDraft) {
      existing = await AltSheetRow(req.user.academyId).findById(
        limitCheck.existingDraft._id
      );
    }

    const conflict = findRowConflict(existing, req.body); // 그사이 다른 곳에서 저장했으면 알린다
    if (conflict) return res.status(409).send(conflict);
    const { data } = collectRespondentFieldData(form, recalculated(form.fields, readSheetData(existing?.data), req.body.data), await conditionClock(req.user.academyId, form));
    const from = await fromOf({ academyId: req.user.academyId, user: req.user, target: form, rowId: req.body.from });
    const now = new Date();
    let occurrenceKeyToStamp;
    if (isWeekdayScheduleEnabled(form)) {
      if (existing?._weekdayOccurrenceKey) {
        occurrenceKeyToStamp = existing._weekdayOccurrenceKey;
      } else {
        const resolved = resolveOccurrenceKey(
          form,
          now,
          requestedOccurrenceKey,
          submittedRows,
          zone
        );
        if (resolved.error) {
          return res.status(403).send({ message: resolved.error, code: resolved.code });
        }
        occurrenceKeyToStamp = resolved.occurrence?.key;
      }
    }

    if (existing) {
      for (const [fieldId, value] of Object.entries(data)) {
        existing.data.set(fieldId, value);
      }
      if (from) existing._from = from;
      existing.isDraft = true;
      existing._submittedAt = undefined;
      existing._updatedAt = now;
      if (occurrenceKeyToStamp && !existing._weekdayOccurrenceKey) {
        existing._weekdayOccurrenceKey = occurrenceKeyToStamp;
      }
      existing.markModified("data");
      await existing.save();
      return res.status(200).send({ row: existing });
    }

    const row = await AltSheetRow(req.user.academyId).create({
      sheet: form.sheet,
      form: form._id,
      board: form.board,
      ...respondent,
      data,
      ...(from ? { _from: from } : {}),
      isDraft: true,
      _updatedAt: now,
      ...(occurrenceKeyToStamp
        ? { _weekdayOccurrenceKey: occurrenceKeyToStamp }
        : {}),
    });

    return res.status(200).send({ row });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function CAltSheetRow API
 * @description Form 응답 제출 또는 기존 행 수정 (`row` + allowResubmit)
 * @version 1.0.0
 */
export const create = async (req, res) => {
  let locks;
  try {
    for (let field of ["form", "data"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.body.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    // 서명·손그림·위치: 이 아카데미 양식 첨부·올바른 좌표만 받는다
    const specialAnswerError = sanitizeSpecialAnswers(
      form.fields,
      req.body.data,
      req.user.academyId
    );
    if (specialAnswerError) {
      return res.status(400).send(specialAnswerError);
    }
    // 응답 권한 + 공개 기간 확인 (학교 역할 그룹 멤버십 반영)
    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    const zone = await requestTimeZone(req); // 회차 판정은 이 요청 내내 같은 시간대
    const respondCheck = canRespondForm(
      form,
      board,
      req.user,
      new Date(),
      viewer,
      zone
    );
    if (!respondCheck.allowed) {
      return res.status(403).send(bodyOf(respondCheck));
    }
    if (isExamForm(form)) return fail(res, 409, "examUseScreen"); // 시험은 services/quizExam.js 한 길로만 풀고 낸다
    const respondent = await respondentOf({ academyId: req.user.academyId, board, user: req.user });
    const hasWorkflowFields = form.fields.some(
      (field) => field.type === "approval" || field.type === "circulation"
    );
    const { approvalCandidates, circulationCandidates } = hasWorkflowFields
      ? await loadWorkflowCandidateMaps(req.user.academyId, form, board)
      : { approvalCandidates: new Map(), circulationCandidates: new Map() };
    const approvalSubmitOptions = {
      hasApprovalGroups: formHasApprovalGroups(form),
      approvalCandidates,
      circulationCandidates,
    };
    const circulationSubmitOptions = { candidates: circulationCandidates };

    // 같은 사람의 신청은 하나씩: 여러 창에서 함께 내도 앞의 응답을 보고 판단한다
    locks = submitLocks(AltFormDupCounter(req.user.academyId), form._id);
    await locks.hold(respondentLock(req.user._id));

    // 기존 응답: 단건 재제출, 초안 승격, 또는 복수 응답에서 지정한 행 수정
    let existing = null;
    let promotingDraft = false;
    if (req.body.row) {
      existing = await AltSheetRow(req.user.academyId).findById(req.body.row);
      if (!existing || !existing.isActive) {
        return res.status(404).send({ message: __NOT_FOUND("row") });
      }
      const existingFormId = existing.form?._id || existing.form;
      if (String(existingFormId) !== String(form._id)) {
        return fail(res, 400, "formMismatch");
      }
      const respondentId = existing._respondent?._id || existing._respondent;
      if (!respondentId || String(respondentId) !== String(req.user._id)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
      promotingDraft = isDraftSheetRow(existing);
      if (needsAllowResubmitToEdit(existing) && !form.settings.allowResubmit) {
        return fail(res, 403, "responseEditNotAllowed");
      }
    } else if (!form.settings.allowMultipleResponses) {
      const mine = await AltSheetRow(req.user.academyId).find({
        form: form._id,
        _respondent: req.user._id,
        isActive: true,
      });
      const [submittedDoc] = spentRows(form, splitSheetRows(mine).submittedRows);
      const draftDoc = mine.find((r) => isDraftSheetRow(r));
      if (submittedDoc) {
        existing = submittedDoc;
        if (!form.settings.allowResubmit) {
          return fail(res, 409, "alreadyResponded");
        }
      } else if (draftDoc) {
        existing = draftDoc;
        promotingDraft = true;
      }
    } else {
      const myRows = await AltSheetRow(req.user.academyId)
        .find({
          form: form._id,
          _respondent: req.user._id,
          ...submittedSheetRowFilter(),
        })
        .select("createdAt _submittedAt _weekdayOccurrenceKey")
        .sort({ createdAt: -1 })
        .lean();
      const requestedOccurrenceKey =
        typeof req.body.weekdayOccurrenceKey === "string"
          ? req.body.weekdayOccurrenceKey
          : null;
      const limitCheck = checkMultipleResponseLimit(
        form,
        myRows,
        new Date(),
        requestedOccurrenceKey,
        zone
      );
      if (!limitCheck.allowed) {
        return res.status(409).send(bodyOf(limitCheck));
      }
    }

    const rowConflict = findRowConflict(existing, req.body); // 그사이 다른 곳에서 저장했으면 알린다
    if (rowConflict) return res.status(409).send(rowConflict);
    // 화면이 셈해 보낸 값을 믿지 않고 저장하기 전에 다시 셈한다
    req.body.data = recalculated(form.fields, existing && !promotingDraft ? readSheetData(existing.data) : {}, req.body.data);
    const from = await fromOf({ academyId: req.user.academyId, user: req.user, target: form, rowId: req.body.from });
    if (existing && !promotingDraft) {
      if (isApprovalLocked(existing, form.fields)) {
        return fail(res, 403, "approvalStartedNoEdit");
      }
      // 재제출: 기존 행 업데이트. 처음 낼 때와 같은 검사를 지난다(#2620, services/responseAnswers.js).
      const previousData = readSheetData(existing.data);
      const respondentFields = respondentFieldsOf(form);
      const merged = { ...previousData, ...req.body.data };
      const clock = await conditionClock(req.user.academyId, form);
      const resubmitted = visibleAnswers(respondentFields, merged, clock);
      const resubmitError = await answerError(form, resubmitted, { answers: merged, academyId: req.user.academyId, user: req.user, rowId: existing._id, clock });
      if (resubmitError) return res.status(400).send(resubmitError);
        for (const field of respondentFields) {
          const fieldId = field._id.toString();
          if (resubmitted[fieldId] === null && field.type !== "approval" && field.type !== "circulation") {
            existing.data.set(fieldId, null); // 숨은 질문의 답은 비운다
          } else if (fieldId in req.body.data) {
            const submittedValue = req.body.data[fieldId];
            if (field.type === "approval") {
              const error = validateApprovalSubmit(
                field,
                submittedValue,
                approvalSubmitOptions
              );
              if (error) {
                return res.status(400).send(error);
              }
              existing.data.set(
                fieldId,
                buildApprovalOnSubmit(
                  field,
                  submittedValue,
                  approvalSubmitOptions
                )
              );
            } else if (field.type === "circulation") {
              const error = validateCirculationSubmit(
                field,
                submittedValue,
                circulationSubmitOptions
              );
              if (error) {
                return res.status(400).send(error);
              }
              existing.data.set(
                fieldId,
                buildCirculationOnSubmit(
                  field,
                  submittedValue,
                  circulationSubmitOptions
                )
              );
            } else {
              existing.data.set(fieldId, submittedValue);
            }
          }
        }

        const rowDataObj =
          existing.data instanceof Map
            ? Object.fromEntries(existing.data)
            : { ...(existing.data || {}) };

        if (form.settings?.quizMode) {
          const manual = manualScoresAfterEdit(previousData, rowDataObj);
          const cells = { _quiz_manual: manual, ...quizCells(gradeQuizRow(form, { ...rowDataObj, _quiz_manual: manual }, clock)) };
          for (const [key, value] of Object.entries(cells)) existing.data.set(key, value);
        }

        if (form.settings?.assessmentMode) {
          const prevAssessment = rowDataObj._assessment || null;
          const assessment = applyAssessmentOnSubmit(
            form,
            rowDataObj,
            prevAssessment
          );
          existing.data.set("_assessment", assessment);
        }

        const slotMove = await preRegResubmit({ Rows: AltSheetRow(req.user.academyId), form, existing, previousData, nextData: readSheetData(existing.data) }); // 「사전 등록」은 빈 자리로 옮긴다(#2684)
        if (slotMove?.error) return fail(res, 409, SLOT_MOVE_ERRORS[slotMove.error], slotMove.params);
        for (const [fieldId, value] of Object.entries(slotMove?.slotInfo || {})) existing.data.set(fieldId, value);
        const moved = await claimMovedDupKeys(dupModels(req.user.academyId), form, previousData, readSheetData(existing.data), { respondentId: req.user._id, rowId: existing._id });
        if (!moved.ok) return fail(res, 409, dupKind(moved.mine));

        existing._updatedAt = new Date();
        existing.markModified("data");
        try {
          await existing.save();
        } catch (saveErr) {
          await slotMove?.undo();
          await releaseCounterKeys(
            dupModels(req.user.academyId),
            form._id,
            moved.claimed
          );
          throw saveErr;
        }
        if (moved.release.length > 0) {
          try {
            await releaseCounterKeys(
              dupModels(req.user.academyId),
              form._id,
              moved.release
            );
          } catch (releaseErr) {
            logger.error(releaseErr.message);
          }
        }

        return res.status(200).send({ row: serializeRowForViewer(existing, form, board, req.user, viewer) });
    }

    const respondentFields = respondentFieldsOf(form); // 응답 칸: 숨은 칸은 null, 필수·문서 응답·AI 대화·날짜 검사(#2620), 예약 자리 채우기도 이 목록(#2647)
    const clock = await conditionClock(req.user.academyId, form);
    const data = visibleAnswers(respondentFields, req.body.data, clock);
    const firstError = await answerError(form, data, { answers: req.body.data, academyId: req.user.academyId, user: req.user, rowId: req.body.row || null, clock });
    if (firstError) return res.status(400).send(firstError);

    const rowData = { ...data };
    for (const field of form.fields) {
      const fid = field._id.toString();
      if (field.type === "approval") {
        const error = validateApprovalSubmit(
          field,
          rowData[fid],
          approvalSubmitOptions
        );
        if (error) {
          return res.status(400).send(error);
        }
        rowData[fid] = buildApprovalOnSubmit(
          field,
          rowData[fid],
          approvalSubmitOptions
        );
      } else if (field.type === "circulation") {
        const error = validateCirculationSubmit(
          field,
          rowData[fid],
          circulationSubmitOptions
        );
        if (error) {
          return res.status(400).send(error);
        }
        rowData[fid] = buildCirculationOnSubmit(
          field,
          rowData[fid],
          circulationSubmitOptions
        );
      }
    }

    // counter 필드 검사: 정원이 있으면 세고 저장할 때까지 다른 신청을 기다리게 한다
    const capacity = counterLimitOf(form);
    if (capacity) {
      const isFull = async () =>
        (await AltSheetRow(req.user.academyId).countDocuments({ form: form._id, ...responseRowFilter(form) })) >= capacity;
      if (await isFull()) return fail(res, 409, "capacityFull"); // 이미 찼으면 기다리지 않는다
      await locks.hold(CAPACITY_LOCK);
      if (await isFull()) return fail(res, 409, "capacityFull");
    }

    // 중복 검사
    let claimedCounterKeys = [];
    const dupClaimOptions = {
      respondentId: req.user._id,
      excludeRowId: promotingDraft ? existing?._id : undefined,
    };
    const releaseClaimed = () =>
      releaseCounterKeys(dupModels(req.user.academyId), form._id, claimedCounterKeys);
    const getDupValue = (fieldId) => data[fieldId] ?? req.body.data?.[fieldId]; // 중복 검사에 쓸 값
    const slotPick = slotPickOf(form, getDupValue);
    if (slotPick?.missing.length) return fail(res, 409, "combinationIncomplete", { fields: slotPick.missing.join(", ") });
    const dupFields = slotPick?.none ? [] : getDuplicateCheckFields(form); // 예약 칸을 모두 비웠으면 자리를 잡지 않는다
    if (dupFields.length > 0) {
      const dupMode = dupFields[0].duplicateCheck?.mode || "free";
      const allowedCount = dupFields[0].duplicateCheck?.allowedCount || 1;

      // multiDate 필드 찾기 (toObject로 Mongoose type 프로퍼티 우회)
      const fieldTypeMap = new Map(
        form.fields.map((f) => [
          f._id.toString(),
          f.toObject ? f.toObject().type : f.type,
        ])
      );
      const multiDateDupField = dupFields.find(
        (df) => fieldTypeMap.get(df._id.toString()) === "multiDate"
      );

      // 기본 쿼리 빌더 (multiDate 필드 제외, 배열은 $in으로 요소별 매칭)
      const buildBaseQuery = () => {
        const q = { form: form._id, ...seatHolderFilter() };
        const mdId = multiDateDupField?._id?.toString();
        for (const df of dupFields) {
          const fieldId = df._id.toString();
          if (mdId && fieldId === mdId) continue;
          const val = getDupValue(fieldId);
          // 배열(multiSelect 등)은 요소 중 하나라도 겹치면 중복으로 판정
          q[`data.${fieldId}`] = Array.isArray(val) ? { $in: val } : val;
        }
        return q;
      };

      if (multiDateDupField) {
        // === multiDate 중복 검사: 각 날짜를 개별로 처리 ===
        const mdFieldId = multiDateDupField._id.toString();
        const rawDates = getDupValue(mdFieldId);
        const dates = Array.isArray(rawDates) ? rawDates : [rawDates];

        if (dupMode === "preRegistration") {
          // 같은 사람이 같은 날짜 조합을 두 번 잡지 못하게 먼저 본다
          const mine = await AltSheetRow(req.user.academyId).findOne({
            ...buildBaseQuery(),
            [`data.${mdFieldId}`]: { $in: dates.filter(Boolean) },
            _respondent: req.user._id,
          });
          if (mine) {
            return fail(res, 409, "combinationMine");
          }
          const claimedSlots = [];
          for (const singleDate of dates) {
            if (!singleDate) continue;
            const slotQuery = {
              ...buildBaseQuery(),
              [`data.${mdFieldId}`]: singleDate,
              _respondent: null,
            };
            const now = new Date();
            const emptySlot = await AltSheetRow(
              req.user.academyId
            ).findOneAndUpdate(
              slotQuery,
              {
                $set: {
                  ...respondent,
                  _submittedAt: now,
                  _updatedAt: now,
                  ...Object.fromEntries(
                    respondentFields
                      .filter((f) => !f.duplicateCheck?.enabled)
                      .map((f) => [
                        `data.${f._id.toString()}`,
                        rowData[f._id.toString()],
                      ])
                  ),
                },
              },
              { new: true }
            );
            if (!emptySlot) {
              await releaseSlots(AltSheetRow(req.user.academyId), claimedSlots, respondentFields); // 앞 날짜에서 잡은 자리도 푼다(#2662)
              return fail(res, 409, "combinationClosedOn", { date: singleDate });
            }
            claimedSlots.push(emptySlot);
          }
          if (promotingDraft && existing) {
            await existing.deleteOne();
          }
          return res.status(200).send({ row: serializeRowForViewer(claimedSlots[0], form, board, req.user, viewer) });
        } else {
          // 자유 모드: atomic 카운터로 각 날짜 중복 검사
          const keys = buildDupCounterKeys(dupFields, getDupValue, multiDateDupField);
          const result = await claimDupKeys(
            dupModels(req.user.academyId), form._id, keys, allowedCount, dupClaimOptions
          );
          if (!result.ok) {
            const failedDate = JSON.parse(result.failedKey)[mdFieldId];
            return fail(res, 409, `${dupKind(result.mine)}On`, { date: failedDate });
          }
          claimedCounterKeys = result.claimed;
        }
      } else if (dupMode === "preRegistration") {
        // === 사전 등록 모드 (단일 값) ===
        const dupQuery = buildBaseQuery();
        if (await AltSheetRow(req.user.academyId).exists({ ...dupQuery, _respondent: req.user._id })) {
          return fail(res, 409, "combinationMine");
        }
        const now = new Date();
        const emptySlot = await AltSheetRow(
          req.user.academyId
        ).findOneAndUpdate(
          { ...dupQuery, _respondent: null },
          {
            $set: {
              ...respondent,
              _submittedAt: now,
              _updatedAt: now,
              ...Object.fromEntries(
                respondentFields
                  .filter((f) => !f.duplicateCheck?.enabled)
                  .map((f) => [
                    `data.${f._id.toString()}`,
                    rowData[f._id.toString()],
                  ])
              ),
            },
          },
          { new: true }
        );

        if (!emptySlot) {
          return fail(res, 409, "combinationClosed");
        }

        // 퀴즈 채점 (사전 등록 모드)
        if (form.settings?.quizMode) {
          const quizResult = gradeQuizRow(
            form,
            emptySlot.data instanceof Map
              ? Object.fromEntries(emptySlot.data)
              : emptySlot.data,
            clock
          );
          for (const [key, value] of Object.entries(quizCells(quizResult))) emptySlot.data.set(key, value);
          emptySlot.markModified("data");
          await emptySlot.save();
        }

        // 평가 모드 (사전 등록 슬롯 클레임)
        if (form.settings?.assessmentMode) {
          const slotData =
            emptySlot.data instanceof Map
              ? Object.fromEntries(emptySlot.data)
              : emptySlot.data || {};
          const assessment = applyAssessmentOnSubmit(form, slotData, null);
          emptySlot.data.set("_assessment", assessment);
          emptySlot.markModified("data");
          await emptySlot.save();
        }

        if (promotingDraft && existing) {
          await existing.deleteOne();
        }

        return res.status(200).send({ row: serializeRowForViewer(emptySlot, form, board, req.user, viewer) });
      } else {
        // === 자유 모드 (단일 값): atomic 카운터 ===
        const keys = buildDupCounterKeys(dupFields, getDupValue, null);
        const result = await claimDupKeys(
          dupModels(req.user.academyId), form._id, keys, allowedCount, dupClaimOptions
        );
        if (!result.ok) {
          return fail(res, 409, dupKind(result.mine));
        }
        claimedCounterKeys = result.claimed;
      }
    }

    const now = new Date();
    let occurrenceKeyToStamp;
    if (isWeekdayScheduleEnabled(form)) {
      if (existing?._weekdayOccurrenceKey) {
        occurrenceKeyToStamp = existing._weekdayOccurrenceKey;
      } else {
        const submittedForOcc = await AltSheetRow(req.user.academyId)
          .find({
            form: form._id,
            _respondent: req.user._id,
            isActive: true,
            ...submittedSheetRowFilter(),
          })
          .select("createdAt _submittedAt _weekdayOccurrenceKey isDraft")
          .lean();
        const resolved = resolveOccurrenceKey(
          form,
          now,
          typeof req.body.weekdayOccurrenceKey === "string"
            ? req.body.weekdayOccurrenceKey
            : null,
          submittedForOcc,
          zone
        );
        if (resolved.error) {
          await releaseClaimed();
          return res.status(403).send({ message: resolved.error, code: resolved.code });
        }
        occurrenceKeyToStamp = resolved.occurrence?.key;
      }
    }
    // 퀴즈 자동 채점
    if (form.settings?.quizMode) {
      Object.assign(rowData, quizCells(gradeQuizRow(form, rowData, clock)));
    }

    // 평가 모드: completion 초안 + draft
    if (form.settings?.assessmentMode) {
      rowData._assessment = applyAssessmentOnSubmit(form, rowData, null);
    }

    let row;
    try {
      if (promotingDraft && existing) {
        for (const [key, value] of Object.entries(rowData)) {
          existing.data.set(key, value);
        }
        existing.isDraft = false;
        existing._respondentClass = respondent._respondentClass;
        if (from) existing._from = from;
        existing._submittedAt = now;
        existing._updatedAt = now;
        if (occurrenceKeyToStamp) {
          existing._weekdayOccurrenceKey = occurrenceKeyToStamp;
        }
        existing.markModified("data");
        await existing.save();
        row = existing;
      } else {
        row = await AltSheetRow(req.user.academyId).create({
          sheet: form.sheet,
          form: form._id,
          board: form.board,
          ...respondent,
          data: rowData,
          ...(from ? { _from: from } : {}),
          isDraft: false,
          _submittedAt: now,
          _updatedAt: now,
          ...(occurrenceKeyToStamp
            ? { _weekdayOccurrenceKey: occurrenceKeyToStamp }
            : {}),
        });
      }
    } catch (createErr) {
      // Row 생성 실패 시 카운터 롤백
      await releaseClaimed();
      throw createErr;
    }

    await locks.release(); // 저장했다. 알림을 보내는 동안 다음 신청을 막지 않는다

    // 현재 단계 승인자에게 알림
    const approvalNotifEnabled = await isBoardNotificationEnabled(
      req.user.academyId,
      board.school,
      board,
      "altFormApprovalRequest"
    );
    if (approvalNotifEnabled) {
      const skipCirculationIds = new Set();
      for (const field of form.fields) {
        if (field.type !== "approval") continue;
        const approvalData = normalizeApprovalValue(
          rowData[field._id.toString()],
          field
        );
        const approver = approvalData?.steps?.[0]?.approver;
        if (approver?.user) {
          if (approver.userId) skipCirculationIds.add(approver.userId);
          try {
            await sendAutoNotification({
              academyId: req.user.academyId,
              toUserList: [approver],
              notificationType: "altFormApprovalRequest",
              ...notices.approvalRequestedBy({ form, rowData, userName: req.user.userName, stepLabel: approvalData.steps[0].label }),
              relatedEntity: { type: "altSheetRow", id: row._id },
              fromUser: req.user,
              formName: form.title,
              boardName: board.name,
            });
          } catch {
            logger.warn("승인 요청 알림 전송 실패");
          }
        }
      }
      const circulatees = collectStoredCirculatees(form, rowData).filter(
        (u) => u?.user && u.userId && !skipCirculationIds.has(u.userId)
      );
      if (circulatees.length > 0) {
        try {
          await sendAutoNotification({
            academyId: req.user.academyId,
            toUserList: circulatees,
            notificationType: "altFormApprovalRequest",
            ...notices.circulated({ form, rowData, userName: req.user.userName }),
            relatedEntity: { type: "altSheetRow", id: row._id },
            fromUser: req.user,
            formName: form.title,
            boardName: board.name,
          });
        } catch {
          logger.warn("회람 알림 전송 실패");
        }
      }
    }

    if (row && row.isDraft !== true) {
      emitDomainEvent("form_submitted", {
        academyId: req.user.academyId,
        entityType: "altSheetRow",
        entityId: String(row._id),
        actorUserId: String(req.user._id),
        formName: form.title,
        boardName: board.name,
        kind: "submission",
        title: form.title,
        boardId: String(form.board || ""),
        formId: String(form._id),
      });
    }

    return res.status(200).send({ row: serializeRowForViewer(row, form, board, req.user, viewer) });
  } catch (err) {
    if (err instanceof SubmitBusyError) return fail(res, 503, "submitBusy");
    if (err.code === 11000) {
      return fail(res, 409, "alreadyResponded");
    }
    logger.error(err.message);
    return fail(res, 500, "serverError");
  } finally {
    await locks?.release();
  }
};

/** 보는 사람에게 보이는 칸만 남긴다 (전체 열람자는 그대로). */
const filterRowsForViewer = (rows, { form, viewAll, viewerRole, submitted }) => {
  if (viewAll) return rows;
  for (const row of rows) {
    row.data = filterSheetRowDataForViewer(form, row.data, {
      role: viewerRole,
      canSeeFull: false,
      submitted,
    });
  }
  return rows;
};

/** `ids=a,b,c` → 유효한 ObjectId 목록 (최대 200개) */
const parseRowIdsParam = (raw) =>
  String(raw || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .slice(0, APPROVAL_LIST_MAX_LIMIT);

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRows API
 * @description Sheet 행 조회 (교사: 전체, 학생: 본인만)
 * `ids=a,b,c`면 그 행만, `fields=a,b`면 그 칸만(표 보기) 돌려준다 (권한 범위 안에서).
 * @version 1.1.0
 */
export const find = async (req, res) => {
  try {
    const access = await resolveSheetRowListAccess(req.user, req.query.form);
    if (access.error) {
      return res.status(access.error.status).send(bodyOf(access.error));
    }

    const query = { ...access.query };
    if ("ids" in req.query) {
      // 결재 보기: 인쇄·상세용으로 고른 행만 전체 내용으로 가져온다
      query._id = { $in: parseRowIdsParam(req.query.ids) };
    }
    const rows = await AltSheetRow(req.user.academyId)
      .find(query, sheetRowFieldsProjection(access.form.fields, req.query.fields))
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).send({ rows: filterRowsForViewer(rows, access) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowApprovalList API
 * @description 결재 보기 목록 한 쪽. 상태 칩 개수·검색·항목 필터·정렬을 서버에서 계산하고,
 * 목록에 필요한 칸(결재·제목·파일)만 담아 보낸다. 본문은 `GET /?form&ids=` 로 따로 받는다.
 * @param {string} req.query.form
 * @param {string} [req.query.inbox] - mine|pending|approved|rejected|mineSubmitted|all
 * @param {string} [req.query.sort] - submittedDesc|waitingDesc|stepAsc
 * @param {number} [req.query.skip]
 * @param {number} [req.query.limit] - 1~200, 기본 50
 * @param {string} [req.query.q] - 키워드
 * @param {string} [req.query.textFilters] - JSON { [fieldId]: string }
 * @param {string} [req.query.dateFilters] - JSON { [fieldId]: { from, to } }
 * @returns {{ rows, total, counts, stats }}
 */
export const findApprovalList = async (req, res) => {
  try {
    const access = await resolveSheetRowListAccess(req.user, req.query.form);
    if (access.error) {
      return res.status(access.error.status).send(bodyOf(access.error));
    }
    const opts = parseApprovalListQuery(req.query);
    const fields = access.form.fields || [];
    const searching = !!opts.q.trim() || hasFieldFilters(opts.textFilters, opts.dateFilters);
    // 검색이 없으면 목록 칸만, 있으면 긴 글 칸(기안문 본문 등)만 빼고 받는다.
    // 긴 글 칸은 보는 사람에게 보이는 칸만 DB 정규식으로 찾아 행 id만 받는다.
    const visible = access.viewAll ? fields : getVisibleRowFields(access.form, access.viewerRole, false);
    const longIds = searching ? dbSearchedLongTextIds(visible.filter((f) => f.type !== "content"), fields) : [];
    const Rows = AltSheetRow(req.user.academyId);
    const [rows, longTextHits] = await Promise.all([
      Rows.find(access.query, approvalListProjection(fields, { searching })).sort({ createdAt: -1 }).lean(),
      matchLongTextRowIds((query) => Rows.find(query, { _id: 1 }).lean(), access.query, opts, longIds),
    ]);

    const page = buildApprovalListPage(filterRowsForViewer(rows, access), fields, {
      ...opts,
      longTextHits,
      userId: req.user.userId,
      userOid: req.user._id,
      zone: await requestTimeZone(req),
    });
    return res.status(200).send(page);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowMy API
 * @description 내 응답 목록 조회 (최신순) — 개별 보기용
 * @version 1.1.0
 */
export const findMy = async (req, res) => {
  try {
    if (!("form" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("form") });
    }

    const form = await AltForm(req.user.academyId).findById(req.query.form);
    if (!form || !form.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("form") });
    }

    const board = await findLiveBoard(req.user.academyId, form.board);
    const viewer = board
      ? await boardAccess(req.user.academyId, board, req.user)
      : null;
    const canSeeFullRow =
      board && canViewAllRows(form, board, req.user, viewer);
    const viewerRole = board
      ? getFormViewerRole(form, board, req.user, viewer) || "respondent"
      : "respondent";

    const rows = await AltSheetRow(req.user.academyId)
      .find({
        form: req.query.form,
        _respondent: req.user._id,
        isActive: true,
      })
      .lean();

    const sorted = sortMyRowsForReview(rows);

    if (!canSeeFullRow) {
      for (const row of sorted) {
        row.data = filterSheetRowDataForViewer(form, row.data, {
          role: viewerRole,
          canSeeFull: false,
        });
      }
    }

    return res.status(200).send({ rows: sorted });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function UAltSheetRow API
 * @description Sheet 셀 값 수정 (교사: owner 필드 편집)
 * @version 1.0.0
 */
export const update = async (req, res) => {
  try {
    const row = await AltSheetRow(req.user.academyId).findById(req.params._id);
    if (!row || !row.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("row") });
    }
    if (isDraftSheetRow(row)) {
      return fail(res, 400, "draftNoGradeOrApprove");
    }

    const board = await findLiveBoard(req.user.academyId, row.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    const form = await AltForm(req.user.academyId).findById(row.form);
    if (!form || !form.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("form") });
    }

    const specialAnswerError = sanitizeSpecialAnswers(form.fields, req.body.data, req.user.academyId) || choiceAnswerError(form.fields, req.body.data); // 선택지 밖 답 막기(#2613)
    if (specialAnswerError) return res.status(400).send(specialAnswerError);

    const approvalFieldValue = (field) => {
      const fid = field?._id != null ? String(field._id) : "";
      if (!fid) return undefined;
      return row.data?.get?.(fid) || row.data?.[fid];
    };

    // 승인 필드: 현재 단계 승인자 본인도 허용된 응답 필드를 업데이트 가능
    const canApproveAny = form.fields.some((f) => {
      if (f.type !== "approval") return false;
      return isCurrentApprover(
        approvalFieldValue(f),
        req.user.userId,
        f
      );
    });
    const canCancelAny = form.fields.some((f) => {
      if (f.type !== "approval") return false;
      return canCancelLastApproval(
        approvalFieldValue(f),
        req.user.userId,
        f
      );
    });

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    const role = getAltBoardRole(board, req.user, viewer);
    const isAdmin =
      role === "admin" ||
      isSchoolManager(req.user, board?.school || board?.schoolId);

    if (!isAdmin && !canApproveAny && !canCancelAny) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const notifications = [];
    const addedCirculation = [];
    let workflowMaps = null;
    const loadWorkflowMaps = async () => {
      workflowMaps ||= await loadWorkflowCandidateMaps(req.user.academyId, form, board);
      return workflowMaps;
    };
    if (req.body.data) {
      if (isAdmin) req.body.data = recalculated(form.fields, readSheetData(row.data), req.body.data);
      for (const [key, value] of Object.entries(req.body.data)) {
        const field = form.fields.find((f) => f._id.toString() === key);
        const prev = row.data?.get?.(key) || row.data?.[key];
        const currentFieldApprover =
          field?.type === "approval" &&
          isCurrentApprover(prev, req.user.userId, field);
        const canCancelThisField =
          field?.type === "approval" &&
          canCancelLastApproval(prev, req.user.userId, field);
        const authorization = authorizeSheetRowFieldUpdate({
          field,
          value,
          isAdmin,
          canApproveAny,
          isCurrentFieldApprover: currentFieldApprover,
          canCancelThisField,
        });
        if (!authorization.ok) {
          return res.status(403).send(bodyOf(authorization));
        }

        if (authorization.kind === "approval") {
          const result = applyApprovalAction(
            prev,
            field,
            req.user.userId,
            value.status,
            value.reason
          );
          if (!result.ok) {
            return res.status(result.status || 403).send(bodyOf(result));
          }
          row.data.set(key, result.value);
          notifications.push({
            kind: "action",
            result,
            reason: value.reason || "",
          });
        } else if (authorization.kind === "approvalCancel") {
          const result = applyApprovalCancel(prev, field, req.user.userId);
          if (!result.ok) {
            return res.status(403).send(bodyOf(result));
          }
          row.data.set(key, result.value);
          notifications.push({ kind: "cancel", result });
        } else if (authorization.kind === "approvalLineEdit") {
          const { approvalCandidates } = await loadWorkflowMaps();
          const result = applyApprovalLineEdit(
            prev,
            field,
            req.user.userId,
            value.lineEdit.steps,
            approvalCandidates,
            value.lineEdit.fromStep
          );
          if (!result.ok) return res.status(result.stale ? 409 : 400).send(bodyOf(result));
          row.data.set(key, result.value);
        } else if (authorization.kind === "circulation") {
          const { circulationCandidates } = await loadWorkflowMaps();
          const error = validateCirculationSubmit(field, value, {
            candidates: circulationCandidates,
          });
          if (error) {
            return res.status(400).send(error);
          }
          const next = buildCirculationOnSubmit(field, value, {
            candidates: circulationCandidates,
          });
          addedCirculation.push(...addedCirculatees(prev, next));
          row.data.set(key, next);
        } else {
          row.data.set(key, value);
        }
      }
      row._updatedAt = new Date();
      if (!row._submittedAt && Object.values(req.body.data).some((v) => v !== null && v !== undefined && v !== "")) row._submittedAt = row._updatedAt; // 빈 행에 값이 들어오면 그때 응답(#2615)
      row.markModified("data");
    }

    const rejected = notifications.some(({ kind, result }) => kind === "action" && result.value.overallStatus === "rejected");
    if (rejected) await saveRejected({ models: dupModels(req.user.academyId), form, row }); // 반려하면 예약 자리도 비운다
    else await row.save();

    for (const notification of notifications) {
      if (notification.kind === "cancel") {
        await sendApprovalCancelNotifications({
          academyId: req.user.academyId,
          board,
          form,
          row,
          fromUser: req.user,
          result: notification.result,
        });
        continue;
      }
      await sendApprovalActionNotifications({
        academyId: req.user.academyId,
        board,
        form,
        row,
        fromUser: req.user,
        result: notification.result,
        reason: notification.reason,
      });
    }

    const newCirculatees = addedCirculatees([], addedCirculation).filter(
      (u) => u.userId !== req.user.userId
    );
    if (newCirculatees.length > 0) {
      const approvalNotifEnabled = await isBoardNotificationEnabled(
        req.user.academyId,
        board.school,
        board,
        "altFormApprovalRequest"
      );
      if (approvalNotifEnabled) {
        try {
          const rowData =
            row.data instanceof Map
              ? Object.fromEntries(row.data)
              : { ...(row.data || {}) };
          await sendAutoNotification({
            academyId: req.user.academyId,
            toUserList: newCirculatees,
            notificationType: "altFormApprovalRequest",
            ...notices.circulated({ form, rowData, userName: req.user.userName }),
            relatedEntity: { type: "altSheetRow", id: row._id },
            fromUser: req.user,
            formName: form.title,
            boardName: board.name,
          });
        } catch {
          logger.warn("회람 알림 전송 실패");
        }
      }
    }

    return res.status(200).send({
      row: serializeRowForViewer(row, form, board, req.user, viewer),
    });
  } catch (err) {
    if (err?.name === "VersionError") {
      return fail(res, 409, "rowEditConflict");
    }
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function UAltSheetCells API
 * @description 시트에서 바꾼 칸들을 한 번에 저장 (보드 관리자)
 * @param {string} req.body.form
 * @param {{ row: string, field: string, value: any, base: any }[]} req.body.changes - base는 화면이 본 값
 * @returns {{ saved: object[], conflicts: object[], invalid: object[] }} 못 넣은 칸이 있어도 200
 */
export const updateCells = async (req, res) => {
  try {
    const bodyError = cellChangesError(req.body.changes);
    if (bodyError) return res.status(400).send(bodyError);

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.body.form, { lean: true });
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardViewerOf(req.user.academyId, board, req.user);
    const isAdmin =
      getAltBoardRole(board, req.user, viewer) === "admin" ||
      isSchoolManager(req.user, board.school || board.schoolId);
    if (!isAdmin) return res.status(403).send({ message: PERMISSION_DENIED });

    return res
      .status(200)
      .send(await saveSheetCells({ academyId: req.user.academyId, form, changes: req.body.changes }));
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function UAltSheetRowsBulkApprove API
 * @description 현재 결재자가 여러 행을 한 번에 승인·반려
 */
export const bulkApprove = async (req, res) => {
  try {
    const parsed = validateBulkApproveRequest(req.body);
    if (!parsed.ok) {
      return res.status(parsed.status).send(bodyOf(parsed));
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, parsed.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    const succeeded = [];
    const failed = [];

    for (const item of parsed.items) {
      try {
        const row = await AltSheetRow(req.user.academyId).findById(item.rowId);
        if (!row || !row.isActive) {
          failed.push({ rowId: item.rowId, message: __NOT_FOUND("row") });
          continue;
        }
        if (String(row.form) !== String(form._id)) {
          failed.push({ rowId: item.rowId, message: PERMISSION_DENIED });
          continue;
        }
        if (isDraftSheetRow(row)) {
          failed.push({ rowId: item.rowId, ...sentence("draftNoGradeOrApprove") });
          continue;
        }

        const field = form.fields.find(
          (f) => f._id.toString() === item.fieldId
        );
        if (!field || field.type !== "approval") {
          failed.push({ rowId: item.rowId, message: __NOT_FOUND("field") });
          continue;
        }

        const prev = row.data?.get?.(item.fieldId) || row.data?.[item.fieldId];
        if (!isCurrentApprover(prev, req.user.userId, field)) {
          failed.push({ rowId: item.rowId, ...sentence("notCurrentApprover") });
          continue;
        }

        const result = applyApprovalAction(
          prev,
          field,
          req.user.userId,
          parsed.status,
          parsed.reason
        );
        if (!result.ok) {
          failed.push({ rowId: item.rowId, ...bodyOf(result) });
          continue;
        }

        row.data.set(item.fieldId, result.value);
        row._updatedAt = new Date();
        row.markModified("data");
        if (result.value.overallStatus === "rejected") await saveRejected({ models: dupModels(req.user.academyId), form, row });
        else await row.save();

        await sendApprovalActionNotifications({
          academyId: req.user.academyId,
          board,
          form,
          row,
          fromUser: req.user,
          result,
          reason: parsed.reason,
        });

        succeeded.push({
          rowId: item.rowId,
          row: serializeRowForViewer(row, form, board, req.user, viewer),
        });
      } catch (err) {
        if (err?.name === "VersionError") {
          failed.push({ rowId: item.rowId, ...sentence("rowProcessConflict") });
          continue;
        }
        logger.error(err.message);
        failed.push({ rowId: item.rowId, ...sentence("serverError") });
      }
    }

    return res.status(200).send({ succeeded, failed });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function DAltSheetRow API
 * @description Sheet 행 삭제 / 응답 철회
 * @version 1.0.0
 */
export const remove = async (req, res) => {
  try {
    const row = await AltSheetRow(req.user.academyId).findById(req.params._id);
    if (!row || !row.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("row") });
    }

    const board = await findLiveBoard(req.user.academyId, row.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    // admin 또는 시스템 manager이거나, 본인 응답 + 응답 수정(삭제 포함) 허용
    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    const role = getAltBoardRole(board, req.user, viewer);
    const isAdmin =
      role === "admin" ||
      isSchoolManager(req.user, board?.school || board?.schoolId);
    const isOwner = row._respondent && row._respondent.equals(req.user._id);

    const form = await AltForm(req.user.academyId).findById(row.form);

    if (!isAdmin && !(isOwner && !isExamForm(form) && (form?.settings?.allowResubmit || canOwnerDeleteDraft(row, req.user._id)))) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    if (!isAdmin && isApprovalLocked(row, form?.fields)) {
      return fail(res, 403, "approvalStartedNoDelete");
    }
    if (form && !isDraftSheetRow(row) && !row._seatFreed) {
      const dupFields = getDuplicateCheckFields(form);
      const dupMode = dupFields[0]?.duplicateCheck?.mode;
      if (dupFields.length > 0 && dupMode === "free") {
        const fieldTypeMap = new Map(
          form.fields.map((f) => [
            f._id.toString(),
            f.toObject ? f.toObject().type : f.type,
          ])
        );
        const multiDateDupField = dupFields.find(
          (df) => fieldTypeMap.get(df._id.toString()) === "multiDate"
        );
        const rowData =
          row.data instanceof Map ? Object.fromEntries(row.data) : row.data;
        const getDupValue = (fieldId) => rowData[fieldId];
        const keys = buildDupCounterKeys(dupFields, getDupValue, multiDateDupField);
        await releaseCounterKeys(
          dupModels(req.user.academyId),
          form._id,
          rowCounterKeys(keys, row._respondent?._id || row._respondent)
        );
      }
    }

    const openSlot = await keepSlotOpen({ Rows: AltSheetRow(req.user.academyId), form, row, respondentFields: form ? respondentFieldsOf(form) : [] }); // 예약을 지우면 자리는 남긴다(#2684)
    try {
      await row.deleteOne();
    } catch (deleteErr) {
      await openSlot?.deleteOne();
      throw deleteErr;
    }
    await forgetAttempt(req.user.academyId, form, row._respondent);
    return res.status(200).send(openSlot ? { openSlot } : undefined);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function CAltSheetRowsBulk API
 * @description 다중 행 입력 (교사 직접 입력)
 * @version 1.0.0
 */
export const createBulk = async (req, res) => {
  try {
    for (let field of ["form", "rows"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.body.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    if (!canViewAllRows(form, board, req.user, viewer)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const now = new Date();
    const docs = req.body.rows.map((r) => ({
      sheet: form.sheet,
      form: form._id,
      board: form.board,
      _respondent: r._respondent || null,
      _respondentId: r._respondentId || null,
      _respondentName: r._respondentName || null,
      data: r.data || {},
      _submittedAt: Object.values(r.data || {}).some((v) => v !== null && v !== undefined && v !== "") ? now : null, // 빈 「행 추가」는 채점 대기로 세지 않는다(#2615)
      _updatedAt: now,
      isDraft: false,
    }));

    const rows = await AltSheetRow(req.user.academyId).insertMany(docs);

    return res.status(200).send({ rows, created: rows.length });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowSubmissionStatus API
 * @description 제출 현황 조회 (관리자용)
 */
export const findSubmissionStatus = async (req, res) => {
  try {
    if (!("form" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("form") });
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.query.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    if (!canViewAllRows(form, board, req.user, viewer)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    await settleExpiredAttempts(req.user.academyId, form);
    // 화면·Alter가 같은 셈을 쓴다(services/formRespondents.js tallySubmissions).
    const tally = await tallySubmissions(req.user.academyId, form, board);
    const users = await User(req.user.academyId)
      .find({ _id: { $in: tally.missingIds } })
      .select("_id userId userName")
      .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const asSubmitted = (r) => ({
      userId: r._respondentId,
      userName: r._respondentName,
      submittedAt: r._submittedAt,
    });
    const submitted = Array.from(tally.submitted.values()).map(asSubmitted);
    // 대상 밖(작성자·관리자)이 직접 낸 응답. 버리면 「총 0명 중 0명 / 모두 제출했습니다!」로 보였다(#1159 40R).
    const outside = Array.from(tally.outside.values()).map(asSubmitted);
    const unsubmitted = tally.missingIds.map((oid) => {
      const user = userMap.get(oid);
      return { userId: user?.userId || oid, userName: user?.userName || "" };
    });

    return res.status(200).send({
      total: tally.ids.length,
      submitted,
      unsubmitted,
      outside,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function CAltSheetRowSendReminder API
 * @description 미제출자에게 알림 발송. 보낸 명단에서 이 활동의 응답 대상 중 아직 안 낸 사람에게만 간다
 */
export const sendReminder = async (req, res) => {
  try {
    for (let field of ["form", "userIds"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.body.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    if (!canViewAllRows(form, board, req.user, viewer)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const toUserList = await missingAmong(req.user.academyId, form, board, req.body.userIds);

    if (toUserList.length === 0) {
      return res.status(200).send({ sent: 0 });
    }

    if (!(await isSchoolNotificationOn(req.user.academyId, board.school, "formReminder"))) {
      return res.status(409).send({ message: SCHOOL_NOTIFICATION_OFF });
    }

    await sendAutoNotification({
      academyId: req.user.academyId,
      toUserList,
      notificationType: "reminder",
      schoolId: board.school,
      ...notices.formReminder({ formTitle: form.title, message: reminderMessageOf(req.body.message), due: dueParts(form.settings?.closeAt, new Date(), await requestTimeZone(req)) }),
      relatedEntity: { type: "altForm", id: form._id },
      fromUser: req.user,
    });
    await recordFormReminder({ academyId: req.user.academyId, form, sender: req.user, toUserList });

    return res.status(200).send({ sent: toUserList.length });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowCount API
 * @description Form 응답 수 조회 (counter 필드용)
 */
export const findCount = async (req, res) => {
  try {
    // 응답 수도 응답을 읽는 경로라 목록과 같은 판정을 거친다(양식 구성원·승인자만).
    const access = await resolveSheetRowListAccess(req.user, req.query.form);
    if (access.error) {
      return res.status(access.error.status).send(bodyOf(access.error));
    }

    const count = await AltSheetRow(req.user.academyId).countDocuments({
      form: access.form._id,
      ...submittedSheetRowFilter(),
      _respondent: { $ne: null },
    });

    return res.status(200).send({ count });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

const isHexObjectId = (value) =>
  typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowAvailableOptions API
 * @description 자유 모드 중복 검사 선택 필드의 남은 옵션
 */
export const findAvailableOptions = async (req, res) => {
  try {
    if (!("form" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("form") });
    }
    if (!("field" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("field") });
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.query.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    if (!isFormMember(form, board, req.user, viewer)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const dupFields = getDuplicateCheckFields(form);
    const mode = dupFields[0]?.duplicateCheck?.mode || "free";
    if (dupFields.length === 0 || mode !== "free") {
      return fail(res, 400, "freeModeDupCheckOnly");
    }

    const targetField = form.fields.find(
      (field) => String(field._id) === String(req.query.field)
    );
    if (
      !targetField ||
      !targetField.duplicateCheck?.enabled ||
      !isSeatFieldType(dupFieldType(targetField))
    ) {
      return res.status(400).send({ message: FIELD_REQUIRED("field") });
    }

    let values = {};
    if (req.query.values != null && req.query.values !== "") {
      try {
        const parsed = JSON.parse(req.query.values);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return fail(res, 400, "valuesFormatInvalid");
        }
        values = parsed;
      } catch {
        return fail(res, 400, "valuesFormatInvalid");
      }
    }

    let excludeRowId = "";
    if (req.query.excludeRow && isHexObjectId(String(req.query.excludeRow))) {
      const excluded = await AltSheetRow(req.user.academyId)
        .findById(req.query.excludeRow)
        .select("_id form _respondent isActive")
        .lean();
      const sameForm =
        excluded &&
        excluded.isActive !== false &&
        String(excluded.form) === String(form._id);
      const respondentId = excluded?._respondent?._id || excluded?._respondent;
      if (
        sameForm &&
        respondentId &&
        String(respondentId) === String(req.user._id)
      ) {
        excludeRowId = String(excluded._id);
      }
    }

    const rows = await AltSheetRow(req.user.academyId)
      .find({
        form: form._id,
        ...seatHolderFilter(),
      })
      .select("_id data")
      .lean();

    const allowedCount = dupFields[0]?.duplicateCheck?.allowedCount || 1;
    // options는 left를 모르는 예전 화면이 쓴다
    const { ready, left, options } = freeSeats({ dupFields, targetField, values, rows, allowedCount, excludeRowId });
    return res.status(200).send({ ready, left, options, limit: allowedCount });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowAvailableCombinations API
 * @description 중복 검사 - 사용 가능한 조합 조회 (캐스케이딩 필터용)
 */
export const findAvailableCombinations = async (req, res) => {
  try {
    // 조합 수도 다른 응답에서 나오므로 목록과 같은 판정을 거친다(양식 구성원·승인자만).
    const access = await resolveSheetRowListAccess(req.user, req.query.form);
    if (access.error) {
      return res.status(access.error.status).send(bodyOf(access.error));
    }
    const { form } = access;

    const dupFields = getDuplicateCheckFields(form);
    if (dupFields.length === 0) {
      return res.status(200).send({ combinations: [] });
    }

    // 필터 조건 구성(글자·숫자 값만, 연산자 객체는 버린다)
    const query = { form: form._id, ...submittedSheetRowFilter() };
    for (const [fieldId, value] of Object.entries(scalarFieldFilters(req.query.filters))) {
      query[`data.${fieldId}`] = value;
    }

    // 사전 등록 모드: 빈 슬롯(respondent=null) 기준
    const mode = dupFields[0].duplicateCheck?.mode || "free";
    const allowedCount = dupFields[0].duplicateCheck?.allowedCount || 1;

    if (mode === "preRegistration") {
      // 모든 행 조회
      const allRows = await AltSheetRow(req.user.academyId)
        .find(query)
        .lean();

      // 조합별 그룹화
      const combMap = new Map();
      for (const row of allRows) {
        const key = dupFields
          .map((f) => String(row.data?.[f._id.toString()] ?? ""))
          .join("||");
        if (!combMap.has(key)) {
          combMap.set(key, {
            values: Object.fromEntries(
              dupFields.map((f) => [
                f._id.toString(),
                row.data?.[f._id.toString()],
              ])
            ),
            total: 0,
            filled: 0,
          });
        }
        const entry = combMap.get(key);
        entry.total++;
        if (row._respondent) entry.filled++;
      }

      const combinations = Array.from(combMap.values()).map((c) => ({
        values: c.values,
        total: c.total,
        availableCount: c.total - c.filled,
      }));

      return res.status(200).send({ combinations });
    } else {
      // 자유 모드: 기존 사용량 조회
      const rows = await AltSheetRow(req.user.academyId).find(query).lean();
      const combMap = new Map();
      for (const row of rows) {
        const key = dupFields
          .map((f) => String(row.data?.[f._id.toString()] ?? ""))
          .join("||");
        combMap.set(key, (combMap.get(key) || 0) + 1);
      }

      const combinations = Array.from(combMap.entries()).map(
        ([key, count]) => ({
          values: Object.fromEntries(
            key.split("||").map((v, i) => [dupFields[i]._id.toString(), v])
          ),
          availableCount: Math.max(0, allowedCount - count),
        })
      );

      return res.status(200).send({ combinations });
    }
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function CAltSheetRowImportCsv API
 * @description CSV 데이터 가져오기
 */
export const importCsv = async (req, res) => {
  try {
    for (let field of ["form", "rows"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const { form, board, error } = await loadLiveFormBoard(req.user.academyId, req.body.form);
    if (error) return res.status(error.status).send(bodyOf(error));

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    if (!canViewAllRows(form, board, req.user, viewer)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 응답자·제출일을 잇고 줄을 응답으로(#2614). dryRun이면 저장하지 않고 몇 개·누구를 못 찾았는지만 돌려준다.
    const { docs, unmatched } = await sheetCsvDocs(form, req.body.rows, (ids) => User(req.user.academyId).find({ userId: { $in: ids } }).select("userId userName").lean(), { zone: await requestTimeZone(req) });
    if (req.body.dryRun) return res.status(200).send({ rows: [], created: docs.length, unmatched });
    const rows = await AltSheetRow(req.user.academyId).insertMany(docs);

    return res.status(200).send({ rows, created: rows.length, unmatched });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowPendingApprovals API
 * @description 보드에서 내가 승인해야 할 행 + 내가 제출해 승인 대기 중인 행
 */
export const findPendingApprovals = async (req, res) => {
  try {
    if (!("board" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("board") });
    }

    const board = await findLiveBoard(req.user.academyId, req.query.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    const forms = await AltForm(req.user.academyId)
      .find({ board: board._id, isActive: true, isDraft: { $ne: true } })
      .lean();

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    const formContexts = forms
      .map((form) => {
        const approvalFields = (form.fields || []).filter(
          (field) => field.type === "approval"
        );
        if (approvalFields.length === 0) return null;
        const canSeeFull = canViewAllRows(
          form,
          board,
          req.user,
          viewer
        );
        const viewerRole =
          getFormViewerRole(form, board, req.user, viewer) || "respondent";
        return {
          form,
          approvalFields,
          fields: getVisibleRowFields(form, viewerRole, canSeeFull).map(
            pendingFieldMeta
          ),
          canSeeFull,
          viewerRole,
        };
      })
      .filter(Boolean);
    if (formContexts.length === 0) {
      return res.status(200).send({ items: [], outgoing: [], count: 0 });
    }

    const formById = new Map(
      formContexts.map((ctx) => [String(ctx.form._id), ctx])
    );
    const formIds = formContexts.map((ctx) => ctx.form._id);
    const currentApproverOr = formContexts.flatMap((ctx) =>
      ctx.approvalFields.flatMap((field) => {
        const fid = String(field._id);
        return [
          // 진행 중인 결재만 (최종 결재자에게 끝난 결재가 본문째 딸려 오지 않게)
          { [`data.${fid}.currentApproverUserId`]: req.user.userId, ...pendingApprovalCondition(fid) },
          {
            [`data.${fid}.approver.userId`]: req.user.userId,
            [`data.${fid}.version`]: { $ne: 2 },
            $or: [
              { [`data.${fid}.status`]: "pending" },
              { [`data.${fid}.status`]: { $exists: false } },
            ],
          },
        ];
      })
    );
    const [approvalRows, myRows] = await Promise.all([
      AltSheetRow(req.user.academyId)
        .find({
          form: { $in: formIds },
          ...submittedSheetRowFilter(),
          $or: currentApproverOr,
        })
        .sort({ _submittedAt: -1 })
        .limit(500)
        .lean(),
      AltSheetRow(req.user.academyId)
        .find({
          form: { $in: formIds },
          ...submittedSheetRowFilter(),
          _respondent: req.user._id,
          ...anyPendingApprovalCondition(formContexts.flatMap((ctx) => ctx.approvalFields.map((f) => String(f._id)))),
        })
        .sort({ _submittedAt: -1 })
        .limit(500)
        .lean(),
    ]);

    const items = [];
    const outgoing = [];

    for (const row of approvalRows) {
      const ctx = formById.get(String(row.form));
      if (!ctx) continue;
      const rowData = filterSheetRowDataForViewer(ctx.form, row.data, {
        role: ctx.viewerRole,
        canSeeFull: ctx.canSeeFull,
      });
      for (const field of ctx.approvalFields) {
        const fid = String(field._id);
        const raw = row.data?.[fid];
        if (!isCurrentApprover(raw, req.user.userId, field)) continue;
        const normalized = normalizeApprovalValue(raw, field);
        items.push({
          rowId: row._id,
          formId: ctx.form._id,
          formTitle: ctx.form.title,
          fieldId: fid,
          fieldLabel: field.label,
          stepLabel: normalized?.steps?.[normalized.currentStep]?.label,
          respondentName: row._respondentName,
          respondentClass: row._respondentClass,
          respondentId: row._respondentId,
          submittedAt: row._submittedAt || row.createdAt,
          approval: normalized,
          rowData,
          fields: ctx.fields,
        });
      }
    }

    // 내가 제출했고 아직 승인 진행 중인 행
    for (const row of myRows) {
      const ctx = formById.get(String(row.form));
      if (!ctx) continue;
      const rowData = filterSheetRowDataForViewer(ctx.form, row.data, {
        role: ctx.viewerRole,
        canSeeFull: ctx.canSeeFull,
      });
      for (const field of ctx.approvalFields) {
        const fid = String(field._id);
        const raw = row.data?.[fid];
        // 내가 현재 승인해야 하는 건은 items 쪽에만 표시
        if (isCurrentApprover(raw, req.user.userId, field)) continue;
        const normalized = normalizeApprovalValue(raw, field);
        if (!normalized || normalized.overallStatus !== "pending") continue;
        const step = normalized.steps?.[normalized.currentStep];
        outgoing.push({
          rowId: row._id,
          formId: ctx.form._id,
          formTitle: ctx.form.title,
          fieldId: fid,
          fieldLabel: field.label,
          stepLabel: step?.label,
          currentApproverName: step?.approver?.userName,
          currentApproverId: step?.approver?.userId,
          currentStep:
            typeof normalized.currentStep === "number"
              ? normalized.currentStep
              : 0,
          totalSteps: normalized.steps?.length || 0,
          submittedAt: row._submittedAt || row.createdAt,
          approval: normalized,
          rowData,
          fields: ctx.fields,
        });
      }
    }

    items.sort(
      (a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)
    );
    outgoing.sort(
      (a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)
    );

    const shown = new Set([...items, ...outgoing].map((item) => String(item.formId)));
    return res.status(200).send({
      items,
      outgoing,
      outputs: outputsByForm(forms.filter((form) => shown.has(String(form._id)))),
      count: items.length + outgoing.length,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRowSchoolTodos API
 * @description 학교 내 가입 Alt Board의 전역 할 일 (승인·승인진행·미제출)
 */
export const findSchoolTodos = async (req, res) => {
  try {
    if (!("school" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("school") });
    }

    const school = await School(req.user.academyId).findById(req.query.school);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const currentSeasonId = req.query.season || null;
    const { items, count } = await getSchoolTodosForUser(
      req.user.academyId,
      school,
      req.user,
      currentSeasonId
    );

    return res.status(200).send({ items, count });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function RAltSheetRow API
 * @description 행 단건 조회 (알림 딥링크용)
 */
export const findById = async (req, res) => {
  try {
    const row = await AltSheetRow(req.user.academyId)
      .findById(req.params._id)
      .lean();
    if (!row || !row.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("row") });
    }

    const board = await findLiveBoard(req.user.academyId, row.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    const form = await AltForm(req.user.academyId).findById(row.form).lean();
    if (!form) {
      return res.status(404).send({ message: __NOT_FOUND("form") });
    }

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    const role = getAltBoardRole(board, req.user, viewer);
    const isAdmin =
      role === "admin" ||
      role === "writer" ||
      isSchoolManager(req.user, board?.school || board?.schoolId);
    const canSeeFullRow =
      isAdmin || canViewAllRows(form, board, req.user, viewer);
    const viewerRole =
      getFormViewerRole(form, board, req.user, viewer) || "respondent";
    const isOwner =
      row._respondent && String(row._respondent) === String(req.user._id);

    if (isDraftSheetRow(row) && !isOwner) {
      return res.status(404).send({ message: __NOT_FOUND("row") });
    }

    const approvalFields = (form.fields || []).filter((f) => f.type === "approval");
    const isApprover = approvalFields.some((f) =>
      isCurrentApprover(row.data?.[f._id.toString()], req.user.userId, f)
    );
    // 과거 승인자(이미 처리한 단계)도 딥링크 허용
    const wasApprover = approvalFields.some((f) => {
      const raw = row.data?.[f._id.toString()];
      const v = normalizeApprovalValue(raw, f);
      if (!v?.steps) {
        return raw?.approver?.userId === req.user.userId;
      }
      return v.steps.some((s) => s.approver?.userId === req.user.userId);
    });
    const wasCirculatee =
      approvalFields.some((f) => {
        const raw = row.data?.[f._id.toString()];
        const v = normalizeApprovalValue(raw, f);
        return isCirculatee(v || raw, req.user.userId);
      }) || isStoredCirculatee(form, row.data, req.user.userId);

    let submitted = true;
    if (!isAdmin && !isOwner && !isApprover && !wasApprover && !wasCirculatee) {
      if (form.settings?.shareResponses && role === "respondent") {
        submitted = await hasSubmittedForReveal(req.user.academyId, req.user._id, form); // 남의 채점 결과는 나도 낸 뒤에
      } else {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    }

    if (!canSeeFullRow) {
      row.data = filterSheetRowDataForViewer(form, row.data, {
        role: viewerRole,
        canSeeFull: false,
        submitted,
      });
    }

    return res.status(200).send({
      row,
      boardId: board._id,
      formId: form._id,
      formTitle: form.title,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AltSheetRowAPI
 * @function UAltSheetRowAssessment API
 * @description 평가 모드 채점·확정/확정취소
 */
export const updateAssessment = async (req, res) => {
  try {
    const row = await AltSheetRow(req.user.academyId).findById(req.params._id);
    if (!row || !row.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("row") });
    }
    if (isDraftSheetRow(row)) {
      return fail(res, 400, "draftNoGrade");
    }

    const form = await AltForm(req.user.academyId).findById(row.form);
    if (!form || !form.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("form") });
    }
    if (!form.settings?.assessmentMode) {
      return fail(res, 400, "formNotAssessment");
    }

    const board = await findLiveBoard(req.user.academyId, row.board);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    const viewer = await boardViewerOf(
      req.user.academyId,
      board,
      req.user
    );
    if (!canViewAllRows(form, board, req.user, viewer)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const grader = { user: req.user._id?.toString?.() || String(req.user._id), userId: req.user.userId, userName: req.user.userName };
    let assessment =
      row.data?.get?.("_assessment") || row.data?._assessment || {
        byField: {},
        final: { status: "draft" },
      };

    const scoreError = assessmentScoreError(form, req.body.byField); // 만점 넘는 점수는 말없이 맞추지 않는다(#2612)
    if (scoreError) return res.status(400).send(scoreError);
    if (req.body.unfinalize) {
      assessment = unfinalizeAssessment(assessment);
      assessment = recomputeAssessmentTotals(form, assessment);
    } else if (req.body.finalize) {
      // 확정 직전 채점 패치 허용
      if (req.body.byField || req.body.final) {
        assessment = applyAssessmentGradePatch(
          form,
          assessment,
          { byField: req.body.byField, final: req.body.final },
          grader
        );
      }
      const result = finalizeAssessment(form, assessment, grader);
      if (!result.ok) {
        return res.status(400).send(bodyOf(result));
      }
      assessment = result.assessment;
    } else {
      assessment = applyAssessmentGradePatch(
        form,
        assessment,
        { byField: req.body.byField, final: req.body.final },
        grader
      );
    }

    row.data.set("_assessment", assessment);
    row._updatedAt = new Date();
    row.markModified("data");
    await row.save();

    return res.status(200).send({ row, assessment });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
